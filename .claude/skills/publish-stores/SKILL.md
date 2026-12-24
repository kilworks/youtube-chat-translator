---
name: publish-stores
description: Ship Chat Translator for YouTube to the Chrome Web Store and addons.mozilla.org. A tag vX.Y.Z runs the Release workflow, which builds, checks and creates the GitHub release; both stores then go by hand from its zips, with the publisher's keys read by path. Covers the ids, the credentials, a release, the Chrome listing driven over CDP (cws-listing.mjs), AMO through its API, and the journal of the first publication. Use when the user asks to release, upload, publish, tag or ship a version, or to change or check the store listings.
---

# Publishing Chat Translator for YouTube

| What | Value |
|---|---|
| Chrome Web Store item | `fmalmjidgfikhcmgkcoicfgeopcnabhp`, created on 2026-12-18 from a throwaway 0.0.1 draft (`create`) |
| AMO slug | `chat-translator-for-youtube` |
| Repository | `kilworks/youtube-chat-translator` |
| Release workflow | `.github/workflows/release.yml`, on a `v*` tag |

The procedure is the one of Twitch Chat Translator (`kilworks/twitch-chat-translator`, `.claude/skills/publish-stores/SKILL.md`), which this repository was ported from: same scripts, same rules (versioning, store texts, preflight, `stores:verify`). This file holds what differs and what the first publication taught.

**Preparing is not publishing.** Version, CHANGELOG, notes, payloads, preflight and a green pull request are preparation. The tag and every store call wait for kilworks's explicit word.

## Credentials, by path, never printed

One publisher account owns every item of the family, so the Kick files are reused by path. Set them in the same shell call that runs a script (they do not survive to the next call), and never echo them:

```bash
K=$HOME/.config/kick-chat-translator
export CWS_SA_KEY=$K/cws-service-account.json AMO_API_KEY=$K/amo-api.json CWS_PROFILE=$K/cws-browser \
  AMO_SLUG=chat-translator-for-youtube CWS_ITEM_ID=fmalmjidgfikhcmgkcoicfgeopcnabhp
export CWS_PUBLISHER_ID="$(node -p "require(process.env.HOME + '/.config/kick-chat-translator/cws.json').publisherId")"
```

`cws.mjs` has no item default on purpose: without `CWS_ITEM_ID` nothing can reach the Kick (`nkkjmbkmacbdkboijmnhjnblcaiclhni`) or Twitch (`cbfmiinjkceibkpdodaegnmpbeiempib`) item. Mask the publisher id in any output you show (`sed "s/$CWS_PUBLISHER_ID/<publisher>/g"`).

## A release

1. On master, through a pull request with CI green: bump `package.json`, move `## [Unreleased]` in CHANGELOG under the version, rewrite `store/notes/en.txt` (replaced at each release, never prepended). Locally: `npm run release:check && npm run package:all && node scripts/stores/payloads.mjs release/stores`, then the 43 gates (`UX_KIT=<ux kit> node test/e2e/run-gates.mjs --headless`).
2. `npm run stores:preflight` lists what no API does (a new permission's justification, changed descriptions).
3. `git tag -a vX.Y.Z -m "Release X.Y.Z" && git push origin vX.Y.Z`. The workflow builds twice and compares the bytes, signs build provenance and creates the GitHub release with the checksums. It sends nothing to the stores.
4. By hand, from the workflow run of the tag: `gh run download <run id> -R kilworks/youtube-chat-translator -n release -D release` (its zips are the release's, and its `stores/` payloads name the Linux toolchain that built them; a local `payloads.mjs` writes the PC's into the reviewer notes), then
   - Chrome: `cws.mjs cancel` if a submission is in review, `cws.mjs upload release/youtube-chat-translator-X.Y.Z-chromium.zip --publish`, then `cws-listing.mjs status` (the API's PENDING_REVIEW is not proof);
   - AMO: `amo.mjs release <firefox.zip> <source.zip> release/stores/amo-notes.json`, then `amo.mjs listing release/stores/amo-listing.json`.
5. After approval: `npm run stores:verify`.

## Chrome listing: `cws-listing.mjs`

No API sets the listing and no extension may drive the dashboard (Claude in Chrome included: "The extensions gallery cannot be scripted"). `scripts/stores/cws-listing.mjs` speaks CDP to a dedicated, signed-in browser profile (`CWS_PROFILE`). `launch` starts it on a random port kept in `.cdp-port`; signing in again is the person's step (Google asked for it on 2026-12-15). Every command now stops with "Google asks to sign in again" when the dashboard tab has moved to accounts.google.com: before that, each retry opened one more dashboard tab, which Google moved to its sign-in page too (11 tabs that day). Bring that tab to the front and ask the person; never loop on it.

| command | what |
|---|---|
| `create <zip>` | first publication only: "Ajouter un élément", hands the zip over, prints the new id |
| `paste` then `verify` | every `store/chrome/description/<lang>.txt`; `verify` reloads and compares |
| `assets` | icon, five screenshots in the international field, small promo tile, category |
| `privacy` | single purpose, justifications, data categories and certifications of `store/chrome/dashboard/data-usage.txt`, privacy URL |
| `why` | what still blocks a submission; nothing printed means nothing blocks |
| `status` | the "État" tab and whether "Envoyer pour examen" is still live |

A window covered by other windows is `hidden` for Chrome: it draws no frame and drops mouse events. Clicks that must count go through `element.click()` in the page; text fields still need the real mouse click the form listens to, so bring the window to the front first (minimise then maximise it over CDP, then check `document.visibilityState`).

## First publication

What the first publications of the sister extensions taught (id before the tag, zips from CI, a description saved but not kept, the reviewer notes' 3,000 characters, validator warnings) is the journal of `kilworks/douyin-chat-translator` and `kilworks/bilibili-chat-translator`, same path as this file. Three points belong to this one:

- **The name.** YouTube's branding guidelines forbid joining "YouTube" to an app's name and allow "for YouTube": the listing is "Chat Translator for YouTube by kilworks", never "YouTube Chat Translator". No YouTube red, logo or play button in the icon or the images.
- **The message box** was measured signed in on 2026-12-18 and never written into. The store texts, the settings and the README say so; change all of them together once a real message has gone through.
- **A shared dashboard browser.** Another port may be publishing in the same debug browser: `cws-listing.mjs` takes only a tab of its own item, or opens one.
