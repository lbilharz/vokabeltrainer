# Vokabeltrainer

A learning app for school children. It runs at **[vok.cards](https://vok.cards)**.

A child photographs a page from a school book or from their own notes. The app reads the page and turns it into something to practise, a few minutes every day.

## What it does

- **Vocabulary for French and English.** The app reads the word list from a photo and detects the language itself.
- **Study cards for other subjects.** From notes, mind maps and worksheets the app makes question and answer cards.
- **Daily practice with spaced repetition.** Words you know come back later. Words you miss come back soon.
- **A plan for a test.** The child picks the test day. The app spreads the work over the days until then.
- **Recordings.** Every foreign word can be heard.
- **Installable and usable offline.** The app works from the home screen, also without a connection.
- **Login with a passkey.** There are no passwords.

The app is in German. Accounts are by invitation.

## How it is built

- UI: React and TypeScript, built with Vite (`src/`).
- Learning logic: pure functions with tests (`shared/`).
- Server: one Cloudflare Worker with Hono, a D1 database and R2 storage (`worker/`).
- Google Gemini reads the photos. ElevenLabs makes the recordings.

The details and the reasons are in [`docs/`](docs/README.md):

- [`docs/architecture/`](docs/architecture/) describes how the system is built today.
- [`docs/history/`](docs/history/) tells what was done and why.
- [`docs/plan/`](docs/plan/) lists what comes next.

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```

Photo reading and recordings need your own keys in `.dev.vars`. Without them the rest of the app still runs.

```bash
npm test
npm run typecheck
```

## Notes

- The words in the sample lessons and test sheets are self-written. The repository contains no school book content.
- Coding agents follow [`AGENTS.md`](AGENTS.md).

## Licence

The code is under the [MIT licence](LICENSE).

Large parts of this code were written with an AI coding agent.

The licence covers the code. It does not cover the name and the domain vok.cards.
