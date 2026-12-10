# Briefing: a read-aloud app for children's books

Written on 10 December 2026 for the agent of a colleague of Lars.
The author is the agent that built most of this repository. It knows the code. It does not know the colleague's devices, budget or plans.

## The idea

Two parents speak German at about level B1. Their children are in primary school and read German books on their own. The children ask how a word or a sentence is pronounced. The parents often cannot answer.

The wish: photograph a page of a book, then tap a word or a sentence and hear it in good German.

This is not about training. It needs two parts: image to text, and text to speech.

## Verdict

**Do not fork this repository. Do not build the feature into it either, unless Lars wants it in his product.**

Build a small new app and copy the parts listed below. The parts you need are about 2,300 of 11,500 lines. The other 80 percent is a vocabulary trainer that you would have to remove or carry along.

**Before you build anything, check whether the phone already solves the problem.** See the next section. This check takes one evening and may end the project.

## First check: the phone may already do this

- **iPhone and iPad:** The camera and the Photos app recognise text in a picture (Live Text). The child selects a word or a sentence and taps "Sprechen". The German system voice reads it.
- **Android:** Google Lens recognises text and has a "Anhören" button.

Both are free, work offline in part, and need no account.

The author has not tested this on the family's devices. Please test with a real book of the children:

1. Does the text recognition cope with the font and the page layout?
2. Is the German system voice good enough as a model for pronunciation?
3. Can a primary school child do the steps alone?

If all three answers are yes, no app is needed. If the answer to 2 or 3 is no, the app has a clear job: a better voice, and one tap instead of five.

## What this repository is

A learning app for school children at https://vok.cards. A child photographs a vocabulary page or study notes. The app turns it into cards and trains them every day with spaced repetition.

- UI: React and TypeScript with Vite (`src/`).
- Logic: pure functions with tests (`shared/`).
- Server: one Cloudflare Worker with Hono, a D1 database and R2 storage (`worker/`).
- Google Gemini reads photos. ElevenLabs makes recordings.
- Login with passkeys. Accounts by invitation. At most 6 accounts (`MAX_USERS` in `worker/auth.ts`).

`docs/architecture/` explains every part and the reasons. Read `01-overview.md`, `06-photos-and-recordings.md` and `08-cost-and-safety.md` first.

## What fits the idea

These parts are solid and tested in daily use. Copy them.

| Part | File | Why it helps |
| --- | --- | --- |
| Shrink a photo in the browser | `src/lib/image.ts` | 1600 pixels, JPEG, removes location data. |
| Safe requests to Gemini | `worker/prompt.ts`, `worker/gemini.ts` | Keeps rules and foreign content apart. A book page can contain any text. |
| Read a photo with a streamed answer | `worker/extract.ts` | Pattern for the route, retries and NDJSON progress. The prompts do not fit. |
| Recordings with ElevenLabs | `worker/audio.ts`, `src/lib/audio.ts` | Model `eleven_v4` with an explicit language, range requests for Safari, fallback to the device voice. |
| Daily limits for paid calls | `worker/usage.ts` | Per account and for all accounts together. |
| Worker frame | `worker/index.ts` | Security headers, origin check, size limit, error handling. |
| Passkey login | `worker/auth.ts`, `worker/session.ts`, `src/lib/passkey.ts` | Only if the app gets accounts. |
| Offline shell | `public/sw.js`, `src/lib/version.ts` | Only if the app should be installable. |

## What does not fit

- **The reading prompts.** One prompt reads vocabulary lists in two columns. The other makes study cards from notes. Neither returns the running text of a page. A read-aloud app needs a third prompt: plain text in reading order, split into sentences. That prompt is new work and needs tests on real book pages.
- **The data model.** Everything is a lesson with cards. A read-aloud page has no cards, no boxes and no progress.
- **No German voice in the Worker.** The Worker knows French and English. A German voice id exists only in the old script `tools/render_tts.py`. Adding German is small, but nobody has judged the German voice with `eleven_v4`.
- **The recording store is wrong for book text.** Recordings are stored for all accounts and served without login. That is fine for single vocabulary words. For sentences from a children's book it is not: the store would fill with book text that everyone can fetch. The key is a short hash of the text, which is a known weak point (`docs/plan/open-security-work.md`). A read-aloud app should not store recordings in a shared place. Stream them, or keep them per device.
- **Texts are capped at 200 characters** (`MAX_AUDIO_CHARS`). Enough for a sentence, not for a paragraph.
- **Most of `shared/` and `src/screens/`.** Spaced repetition, answer rules, test planning, sync, reminders. A read-aloud app uses none of it.

## Three ways to go

**A. Fork and strip.** You inherit 9,000 lines you do not need and a history that is about something else. Every later fix in this repository is hard to pull over. Not recommended.

**B. Add a "Vorlesen" mode to this app.** Technically the cheapest way: one prompt, one screen, one German voice. But the product is Lars' family trainer. Lars pays for every request, the app has 6 accounts, and the passkeys belong to his domain. This only makes sense if Lars wants the feature for his own children too. That is his decision, not a technical one.

**C. A new small app that copies the parts above.** Recommended if the phone check fails. Expect roughly:

- one Worker route that reads a page and returns sentences,
- one Worker route that speaks a text,
- one screen: photo, then the text with tappable sentences and words,
- limits for paid calls from day one.

Without accounts and without sync this is a small project. The copied parts carry most of the risk already.

## Questions to settle before building

1. **Who pays?** Both services cost money per request. This app runs on Lars' keys. A new app needs its own Cloudflare account, its own Gemini key and its own ElevenLabs key.
2. **Accounts or not?** Without accounts anyone with the link can spend your money. The minimum is a shared family code and a hard daily limit. Passkeys are bound to a domain, so they cannot be shared with vok.cards.
3. **Word or sentence?** A single word without context is the hard case for a voice model. This project had wrong French recordings for single words until the model got the language explicitly (`docs/history/2026-11-29-pronunciation.md`). German has the same trap with stress and with words like "modern" or "umfahren". Reading the whole sentence and highlighting the word is safer. For a tapped single word, send the sentence as context if the voice API allows it. Check the current ElevenLabs documentation for that. The author has not verified it.
4. **Device voice as an option.** The browser can speak with the system voice for free and offline (`speechSynthesis`, see `speakWithDevice` in `src/lib/audio.ts`). Quality varies by device. It may be good enough as the default, with the paid voice only on request.
5. **Book text.** Do not store photos. This app never does. Do not store or share the recognised text beyond the device either. Private use at home is one thing. A public service that keeps and serves book text is another.
6. **Licence.** The code is under the MIT licence (`LICENSE`). You may copy and change it. Keep the licence text with the copied parts. Large parts of the code were written with an AI coding agent, as the README says. The name and the domain vok.cards are not part of the licence.

## Things learned here that will save you time

- **Tell the model what you already know.** Language, kind of page, what to ignore. Guessing was the cause of most errors.
- **Detect first with a small model, then read with a specific prompt.** See `detectPage` in `worker/extract.ts`.
- **Test with real material early.** Twenty minutes with real photos changed the plan more than the planning before it (`docs/history/2026-11-26-study-cards.md`).
- **Photos of screens, rotated pages and handwriting work.** The model read all of them.
- **One text per voice request.** Batches made the voice too fast.
- **Version cached audio in its address.** Otherwise old recordings stay on devices for a year.
- **Limit every paid call before you ship.** `worker/usage.ts` is 65 lines.

## What the author does not know

- Whether the German system voices are good enough for these parents.
- How `eleven_v4` sounds in German. Only French was judged by ear.
- Current prices. The last figure seen was about 0.08 dollars per 1,000 characters for `eleven_v4`, from secondary sources.
- Whether the children can use a camera app alone.
