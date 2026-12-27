# Coding standards

For the review of a diff. Decisions about the work itself are in `docs/phase2.md`; what a tool or test already enforces is not repeated here.

- **Data that leaves the browser or the server** (a new field, table, request or service): `privacy/index.html` tells visitors about it in the same change, and `server/headers.ts` opens for exactly that address.
- **Public by default:** lines are seen by everybody as soon as they pass `src/shared/check.ts`. A change to what is shown, hidden, reported or taken back names who can see the line at every step.
- **Words about the state of a line** (waiting, shown, hidden) are keyed by `Status`, so that a new state or a changed rule is a type error and not a sentence that stays wrong. New ones go beside the existing ones in `src/write/card.ts` or `src/shared/words.ts`.
- **A claim that code passed, fits or is faster** names the command and its own exit code or count. The exit code of `a > log; tail log` is that of `tail`.
- **Anything that lies over the wall** is measured in `tests/browser/fit.spec.ts` (demo) or stands in `.foot` or `.slip` (public wall), and leaves the way out in sight at 360 x 640.
- **`src/data/sheets.json` and `src/data/slots.json`** stay byte for byte: the place of every line hangs on them.
