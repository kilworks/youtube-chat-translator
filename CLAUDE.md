# Chat Translator for YouTube

A browser extension (Manifest V3, Chrome and Firefox) that translates YouTube live chat and its replay, in the page. Preact, Tailwind 4, TypeScript, Vite, Vitest.

Read before deciding anything: [README.md](README.md) (what it does, how it reads YouTube, the known limits), [SECURITY.md](SECURITY.md) and [PRIVACY.md](PRIVACY.md) (what may leave the browser).

## Work

- Branch from `origin/master`, one pull request per fix, imperative English title. Nobody pushes to `master`.
- Before a push: `npm run release:check` (typecheck, lint, tests, build), exit code 0. A test file passing alone proves nothing about the others.
- A fix comes with a test that failed before it. Before changing a behavior, search the tests for it: a test that states it is a decision.
- The browser gates (`test/e2e/run-gates.mjs`) need Playwright outside the project, through `UX_KIT`. CI runs them on every pull request; use CI when they cannot run locally.
- Review the diff with `/code-review medium` before calling a pull request ready, and fix what is real.
- Check that the README still tells the truth about what changed.

## YouTube's page

Everything read from the page is in `src/content/platform/youtube.ts`. Look at the real page before changing a selector: `py -X utf8 test/e2e/youtube_live.py` runs the build in `dist/` on a real live, signed out, then `npx tsx scripts/dom-drift.ts --fresh` checks the selectors against what it saw. These are the first things to run when the chat "broke by itself". The captures stay out of git.

## Shared files

Every path in `sister.txt` is byte for byte identical in `twitch-chat-translator`. Never edit one here: change it there, copy it with `node scripts/sister.mjs copy`, and use the same branch name in both, or the Sister check fails. Site differences live in `src/content/selectors.ts`, `src/shared/bots.ts` and `src/content/platform/`.

## Never without the maintainer's written word

A tag, a release, a store upload or listing change, any file under `store/chrome/description/`, the license (MITNC-1.0), a merge into `master`.

## Writing

No streamer or channel name in code, tests, docs or pull requests. No em dash or en dash. New interface strings go through `node scripts/i18n-add.mjs "English text"`, which fills every catalog, then get reviewed.
