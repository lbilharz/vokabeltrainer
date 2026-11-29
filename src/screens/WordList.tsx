import { useState } from "react";
import { LANG_NAME } from "@shared/lang";
import { LIMITS } from "@shared/limits";
import { getCard, isMastered } from "@shared/srs";
import type { Item, Progress } from "@shared/types";
import { Icon } from "../components/Icon";
import type { SetView } from "../data/sets";
import { speak } from "../lib/audio";

interface Props {
  set: SetView;
  progress: Progress;
  rate: number;
  /** Ändert einen Eintrag. null entfernt ihn. */
  onChange: (itemId: string, change: { fr: string; de: string; n: string } | null) => void;
  onBack: () => void;
}

interface Draft {
  id: string;
  fr: string;
  de: string;
  n: string;
  /** true, sobald "Entfernen" einmal getippt wurde. Der zweite Tipp entfernt. */
  confirm: boolean;
}

/** Alle Einträge einer Lektion. Jeder lässt sich ändern oder entfernen, auch nach dem Speichern. */
export function WordList({ set, progress, rate, onChange, onBack }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const groups: { c: string; items: Item[] }[] = [];
  for (const item of set.items) {
    const group = groups.find((g) => g.c === item.c);
    if (group) group.items.push(item);
    else groups.push({ c: item.c, items: [item] });
  }
  const cards = set.cards;
  const one = cards ? "Karte" : "Vokabel";

  const save = () => {
    if (!draft) return;
    const fr = draft.fr.replace(/\s+/g, " ").trim();
    const de = draft.de.replace(/\s+/g, " ").trim();
    if (!fr || !de) return;
    onChange(draft.id, { fr, de, n: draft.n.replace(/\s+/g, " ").trim() });
    setDraft(null);
  };

  return (
    <main className="screen list">
      <header className="topbar left">
        <button className="icon-btn" aria-label="Zurück zum Lernpfad" onClick={onBack}>
          <Icon name="chevronLeft" size={26} stroke={2.6} />
        </button>
        <h1>{set.label}</h1>
      </header>
      {groups.map((group) => (
        <section key={group.c} className="list-group">
          <h2>{group.c || set.label}</h2>
          <ul>
            {group.items.map((item) => {
              const card = getCard(progress, item.id, 0);
              const status = !card.seen ? "neu" : isMastered(card) ? "sitzt" : "in Arbeit";
              if (draft?.id === item.id) {
                return (
                  <li key={item.id} className="list-edit">
                    <label>
                      {cards ? "Vorderseite" : "Deutsch"}
                      <textarea
                        rows={cards ? 3 : 1}
                        value={draft.de}
                        maxLength={LIMITS.MAX_WORD_CHARS}
                        onChange={(event) => setDraft({ ...draft, de: event.target.value, confirm: false })}
                      />
                    </label>
                    <label>
                      {cards ? "Rückseite" : LANG_NAME[item.lang]}
                      <textarea
                        rows={cards ? 3 : 1}
                        lang={cards ? undefined : item.lang}
                        value={draft.fr}
                        maxLength={LIMITS.MAX_WORD_CHARS}
                        autoCapitalize={cards ? undefined : "none"}
                        autoCorrect={cards ? undefined : "off"}
                        spellCheck={cards}
                        onChange={(event) => setDraft({ ...draft, fr: event.target.value, confirm: false })}
                      />
                    </label>
                    <label>
                      {cards ? "Stichpunkte, mit · getrennt" : "Merkhinweis"}
                      <textarea
                        rows={cards ? 2 : 1}
                        value={draft.n}
                        maxLength={LIMITS.MAX_NOTE_CHARS}
                        onChange={(event) => setDraft({ ...draft, n: event.target.value, confirm: false })}
                      />
                    </label>
                    <div className="list-edit-actions">
                      <button className="btn primary" disabled={!draft.fr.trim() || !draft.de.trim()} onClick={save}>
                        Speichern
                      </button>
                      <button className="btn quiet" onClick={() => setDraft(null)}>
                        Abbrechen
                      </button>
                    </div>
                    {set.items.length > 1 && (
                      <button
                        className="text-btn danger"
                        onClick={() => {
                          if (!draft.confirm) {
                            setDraft({ ...draft, confirm: true });
                            return;
                          }
                          onChange(item.id, null);
                          setDraft(null);
                        }}
                      >
                        {draft.confirm ? `Wirklich entfernen? Noch einmal tippen.` : `${one} entfernen`}
                      </button>
                    )}
                  </li>
                );
              }
              return (
                <li key={item.id}>
                  <div className="list-text">
                    {cards ? (
                      <>
                        <div className="list-de">{item.de}</div>
                        <div className="list-fr">{item.fr}</div>
                      </>
                    ) : (
                      <>
                        <div className="list-fr" lang={item.lang}>
                          {item.fr}
                        </div>
                        <div className="list-de">{item.de}</div>
                      </>
                    )}
                    {item.n && <div className="list-note">{item.n}</div>}
                    <div className={`list-status ${card.seen ? (isMastered(card) ? "good" : "busy") : ""}`}>{status}</div>
                  </div>
                  <div className="list-buttons">
                    {!item.cards && (
                      <button
                        className="speak-btn small"
                        aria-label={`${item.fr} anhören`}
                        onClick={() => speak(item.fr, item.lang, rate)}
                      >
                        <Icon name="speaker" size={22} stroke={2.2} />
                      </button>
                    )}
                    <button
                      className="icon-btn"
                      aria-label={`${one} ändern: ${cards ? item.de : item.fr}`}
                      onClick={() => setDraft({ id: item.id, fr: item.fr, de: item.de, n: item.n ?? "", confirm: false })}
                    >
                      <Icon name="pencil" size={20} stroke={2.2} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </main>
  );
}
