# Wrong French pronunciation and the move to a newer voice model

29 November 2026.

## Why

The family noticed that some French recordings were simply wrong. "Dijon" sounded like "Djon", "pardon" like "paron". The questions were: a better model, context, or a piece of metadata?

## Steps

1. **Cause.** The Worker sent a single word to `eleven_multilingual_v2` without naming the language. The model guesses the language from the text. With short words and names it guesses badly or drops sounds.
2. **Listening test.** A script rendered eight words in four variants with the voice of the app: the old model as before, the old model with `language_code`, `eleven_v3` with `language_code` and `eleven_v4` with `language_code`. A small page played them side by side. The family picked `eleven_v4`.
3. **Switch.** The Worker now uses `eleven_v4` and sends the language of the lesson. English switched too.
4. **A new set of files.** Recordings are cached for a year in browsers and in the service worker. So the new recordings got a new address and a new folder in R2 (`v4/`). The app keeps a separate list for the new set and asks for every word again.
5. **Older app versions.** A request without a set still gets the old files. Nothing new is recorded for it. So a device with an old version costs nothing until it reloads.

## Decisions and reasons

- **Ears decide, not a transcription.** A speech recogniser on single words would have proven little. The people who noticed the problem judged the fix.
- **A set name in the address instead of deleting files.** Deleting in R2 would not clear the caches on the devices.
- **No phonetic spelling yet.** `eleven_v4` accepts a word in phonetic spelling. That is the tool for single words that still sound wrong. It needs a place to store such corrections, and nobody has asked for one yet.

## What was tested

- The listening test, by the family.
- Locally: new recordings for two French words and one English word in the new folder, playback from the new address, an old-style request that records nothing, unknown languages rejected.

## Compromises and open points

- Nobody has listened to the new English recordings.
- "Montréal" was on the list of complaints. In French the "t" is silent, so that recording may have been right.
- The speed setting of the old model (0.95) is gone. The new model has none. The app still sets the speed at playback.
- The old recordings stay in R2. They are small.
- The bundled template recordings in `public/audio/` are from the old model.
- Price: about 0.08 dollars per 1000 characters according to secondary sources. The official price page was not checked.

## Learned

- Tell a model what you already know. The app knew the language of every word and did not pass it on.
- Cached files need a version in their address from the first day.
