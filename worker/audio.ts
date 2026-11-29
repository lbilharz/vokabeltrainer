import { type Context, Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import { FOREIGN } from "../shared/lang";
import { LIMITS } from "../shared/limits";
import { fnv1a, sayText } from "../shared/text";
import type { Foreign } from "../shared/types";
import * as schema from "./db/schema";
import { requireSession } from "./session";
import { spend } from "./usage";

export const audio = new Hono<{ Bindings: Env }>();

/**
 * Stimme, Modell und Format. Die französische Stimme ist dieselbe wie in tools/render_tts.py.
 * Jede Sprache hat eine Stimme, die sie als Muttersprache spricht. Sonst klingt "table" französisch.
 * fr: "Victoria - Content Creator". en: "Alice - Clear, Engaging Educator", britisch wie im Schulbuch.
 */
const VOICE_IDS: Record<Foreign, string> = { fr: "O31r762Gb3WFygrEOGh0", en: "Xb7hH8MSUJpSbSDYk0k2" };
/**
 * Das Modell bekommt die Sprache ausdrücklich mit (`language_code`).
 * Das frühere Modell eleven_multilingual_v2 riet sie aus dem Text und verschluckte bei einzelnen Wörtern Laute:
 * aus "Dijon" wurde "Djon", aus "pardon" wurde "paron". Im Hörvergleich vom 29.11.2026 war eleven_v4 am besten.
 * Dieses Modell kennt keine Angabe zum Tempo. Das Tempo regelt die App beim Abspielen.
 */
const MODEL_ID = "eleven_v4";
const OUTPUT_FORMAT = "mp3_44100_128";
/**
 * Der Satz der Aufnahmen. Er steht vorn im Namen der Datei und in der Adresse.
 * Ein neues Modell bekommt einen neuen Satz. So bleiben alte Aufnahmen nirgends im Zwischenspeicher hängen.
 * Den Namen kennt auch src/lib/audio.ts.
 */
const AUDIO_SET = "v4";
const elevenLabsUrl = (lang: Foreign) =>
  `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_IDS[lang]}?output_format=${OUTPUT_FORMAT}`;

const MAX_RENDERS_PER_CALL = 3;
const TIMEOUT_MS = 30_000;

const requestSchema = z.object({
  texts: z.array(z.string().min(1).max(LIMITS.MAX_AUDIO_CHARS)).min(1).max(LIMITS.MAX_AUDIO_TEXTS),
  /** Die Sprache der Texte. Ältere Fassungen der App schicken sie nicht. Dann ist es Französisch. */
  lang: z.enum(FOREIGN).default("fr"),
  /**
   * Der Satz der Aufnahmen, den die App abspielt. Ältere Fassungen der App schicken ihn nicht.
   * Sie spielen die alten Aufnahmen ab. Für die entsteht nichts Neues mehr.
   */
  set: z.literal(AUDIO_SET).optional(),
});

type Stopped = "limit" | "unconfigured" | "failed";

const NOT_FOUND = { error: "Nicht gefunden." };

/** Ein Text wird immer einzeln gerendert. Mehrere Texte in einer Anfrage machen die Stimme zu schnell. */
async function renderOne(apiKey: string, text: string, lang: Foreign): Promise<ArrayBuffer | null> {
  let spoken = sayText(text, lang);
  if (!/[.?!]$/.test(spoken)) spoken += "."; // Mit Punkt endet die Betonung natürlich.
  try {
    const response = await fetch(elevenLabsUrl(lang), {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: spoken,
        model_id: MODEL_ID,
        language_code: lang,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 200);
      console.error(`Sprachausgabe: ElevenLabs HTTP ${response.status}: ${detail}`);
      return null;
    }
    return await response.arrayBuffer();
  } catch (error) {
    console.error(`Sprachausgabe: keine Antwort von ElevenLabs (${error instanceof Error ? error.name : "Fehler"}).`);
    return null;
  }
}

/**
 * Sorgt dafür, dass zu den Texten einer Sprache eine mp3 im Speicher liegt.
 * Jede Sprache hat ihren eigenen Ordner. Dasselbe Wort klingt in zwei Sprachen verschieden.
 *
 * Vorhandene Dateien gehen in `ready`. Fehlende werden nacheinander gerendert,
 * höchstens MAX_RENDERS_PER_CALL pro Aufruf. Der Rest steht in `pending`.
 */
audio.post("/audio/ensure", async (context) => {
  const db = drizzle(context.env.DB, { schema });
  const session = await requireSession(context, db);

  // Kaputtes JSON und falsche Felder werden in worker/index.ts zu 400.
  const { texts, lang, set } = requestSchema.parse(await context.req.json());
  const folder = set ? `${set}/${lang}` : lang;

  // Pro Hash ein Text. Der Hash gilt für den Text genau so, wie er kam.
  const byHash = new Map<string, string>();
  for (const text of texts) {
    if (!sayText(text, lang)) continue; // Nichts zu sprechen.
    const hash = fnv1a(text);
    if (!byHash.has(hash)) byHash.set(hash, text);
  }

  // Alle Nachfragen beim Speicher laufen zugleich.
  const hashes = [...byHash.keys()];
  const heads = await Promise.all(hashes.map((hash) => context.env.AUDIO.head(`${folder}/${hash}.mp3`)));
  const ready = hashes.filter((_, index) => heads[index]);
  const missing = hashes.filter((_, index) => !heads[index]);

  const pending: string[] = [];
  let stopped: Stopped | undefined;
  // Ohne Satz fragt eine ältere Fassung der App. Für den alten Satz wird nichts mehr aufgenommen.
  const apiKey = set ? context.env.ELEVENLABS_API_KEY : undefined;
  let renders = 0;

  for (let i = 0; i < missing.length; i++) {
    const hash = missing[i]!;
    const rest = () => missing.slice(i);

    if (!apiKey) {
      pending.push(...rest());
      stopped = "unconfigured";
      break;
    }
    if (renders >= MAX_RENDERS_PER_CALL) {
      pending.push(...rest());
      break;
    }

    // Der Aufruf wird vor ElevenLabs gezählt.
    if ((await spend(db, session.userId, "audio")) !== "ok") {
      pending.push(...rest());
      stopped = "limit";
      break;
    }

    renders++;
    const bytes = await renderOne(apiKey, byHash.get(hash)!, lang);
    if (!bytes) {
      pending.push(...rest());
      stopped = "failed";
      break;
    }
    await context.env.AUDIO.put(`${folder}/${hash}.mp3`, bytes, { httpMetadata: { contentType: "audio/mpeg" } });
    ready.push(hash);
  }

  return context.json(stopped ? { ready, pending, stopped } : { ready, pending });
});

/** Liest den Bereich aus einem Range-Header ("bytes=0-99", "bytes=100-", "bytes=-50"). */
function parseRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === "" && match[2] === "")) return null;
  let start: number;
  let end: number;
  if (match[1] === "") {
    const suffix = Number(match[2]);
    if (suffix === 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return null;
  return { start, end };
}

/** Liefert eine mp3. Ohne Anmeldung, die Dateien sind nicht geheim. Mit Range, weil Safari es für Audio braucht. */
audio.get("/audio/:lang/:file", (context) => serve(context, context.req.param("lang"), context.req.param("file"), ""));

/** Die Aufnahmen des aktuellen Satzes. */
audio.get(`/audio/${AUDIO_SET}/:lang/:file`, (context) =>
  serve(context, context.req.param("lang"), context.req.param("file"), `${AUDIO_SET}/`),
);

async function serve(context: Context<{ Bindings: Env }>, lang: string, file: string, prefix: string): Promise<Response> {
  if (!(FOREIGN as readonly string[]).includes(lang)) return context.json(NOT_FOUND, 404);
  if (!/^[0-9a-f]{8}\.mp3$/.test(file)) return context.json(NOT_FOUND, 404);
  const key = `${prefix}${lang}/${file}`;

  const head = await context.env.AUDIO.head(key);
  if (!head) return context.json(NOT_FOUND, 404);

  const headers: Record<string, string> = {
    "Content-Type": "audio/mpeg",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    ETag: head.httpEtag,
  };

  const rangeHeader = context.req.header("range");
  if (rangeHeader) {
    const range = parseRange(rangeHeader, head.size);
    if (!range) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${head.size}` } });
    }
    const length = range.end - range.start + 1;
    const part = await context.env.AUDIO.get(key, { range: { offset: range.start, length } });
    if (!part) return context.json(NOT_FOUND, 404);
    return new Response(part.body, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${range.start}-${range.end}/${head.size}`,
        "Content-Length": String(length),
      },
    });
  }

  const object = await context.env.AUDIO.get(key);
  if (!object) return context.json(NOT_FOUND, 404);
  return new Response(object.body, { headers: { ...headers, "Content-Length": String(object.size) } });
}
