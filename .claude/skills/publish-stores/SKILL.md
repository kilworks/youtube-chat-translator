---
name: publish-stores
description: Ship Chat Translator for YouTube to the Chrome Web Store and addons.mozilla.org. A tag vX.Y.Z runs the Release workflow, which builds, checks and creates the GitHub release; both stores then go by hand from its zips, with the publisher's keys read by path. Covers the ids, the credentials, a release, the Chrome listing driven over CDP (cws-listing.mjs), AMO through its API, and the journal of the first publication. Use when the user asks to release, upload, publish, tag or ship a version, or to change or check the store listings.
---

# Publishing Chat Translator for YouTube

| What | Value |
|---|---|
| Chrome Web Store item | `djahhidpfdeeppcjcpmmbkjhfdkhjmia` |
| AMO slug | `youtube-chat-translator` |
| Repository | `kilworks/youtube-chat-translator` (public, one clean first commit; the development history is a separate private repository and never comes here) |
| Release workflow | `.github/workflows/release.yml`, on a `v*` tag |

The procedure is the one of Twitch Chat Translator (`kilworks/twitch-chat-translator`, `.claude/skills/publish-stores/SKILL.md`), which this repository was ported from: same scripts, same rules (versioning, store texts, preflight, `stores:verify`). This file holds what differs and what the first publication taught.

**Preparing is not publishing.** Version, CHANGELOG, notes, payloads, preflight and a green pull request are preparation. The tag and every store call wait for kilworks's explicit word.

## Credentials, by path, never printed

One publisher account owns the Kick, Twitch and YouTube items, so the Kick files are reused by path. Set them in the same shell call that runs a script (they do not survive to the next call), and never echo them:

```bash
K=$HOME/.config/kick-chat-translator
export CWS_SA_KEY=$K/cws-service-account.json AMO_API_KEY=$K/amo-api.json CWS_PROFILE=$K/cws-browser \
  AMO_SLUG=youtube-chat-translator CWS_ITEM_ID=djahhidpfdeeppcjcpmmbkjhfdkhjmia
export CWS_PUBLISHER_ID="$(node -p "require(process.env.HOME + '/.config/kick-chat-translator/cws.json').publisherId")"
```

`cws.mjs` has no item default on purpose: without `CWS_ITEM_ID` nothing can reach the Kick (`nkkjmbkmacbdkboijmnhjnblcaiclhni`) or Twitch (`cbfmiinjkceibkpdodaegnmpbeiempib`) item. Mask the publisher id in any output you show (`sed "s/$CWS_PUBLISHER_ID/<publisher>/g"`).

## A release

1. On master, through a pull request with CI green: bump `package.json`, move `## [Unreleased]` in CHANGELOG under the version, rewrite `store/notes/en.txt` (replaced at each release, never prepended). Locally: `npm run release:check && npm run package:all && node scripts/stores/payloads.mjs release/stores`, then the 43 gates (`UX_KIT=<ux kit> node test/e2e/run-gates.mjs --headless`).
2. `npm run stores:preflight` lists what no API does (a new permission's justification, changed descriptions).
3. `git tag -a vX.Y.Z -m "Release X.Y.Z" && git push origin vX.Y.Z`. The workflow builds twice and compares the bytes, signs build provenance and creates the GitHub release with the checksums. It sends nothing to the stores.
4. By hand, from the workflow run of the tag: `gh run download <run id> -R kilworks/youtube-chat-translator -n release -D release` (its zips are the release's, and its `stores/` payloads name the Linux toolchain that built them; a local `payloads.mjs` writes the PC's into the reviewer notes, as 1.0.0 did), then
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

## Journal: first publication, 1.0.0, 2026-12-15

- **The id before the tag.** The API cannot create an item, and `CHROME_STORE_ID` ships in the code (`src/shared/constants.ts`, checked by `identity.test.ts`). The item was created from a throwaway 0.0.1 build (`create`), its id committed, then 1.0.0 tagged and uploaded over the draft. Twitch 1.0.0 had shipped with no id and only got it in 1.0.3.
- **`create` called an undeclared `PUBLISHER`**: fixed to `publisher()`.
- **A one-language listing's picker does not open**: `paste` stopped on "language not offered by the picker". It now accepts the language the picker already shows.
- **Saved but not kept.** `paste` read its text back and said saved, yet the description was empty after a reload: the dashboard window was covered, the mouse click on "Enregistrer le brouillon" never reached the page and no save request left. `element.click()` sends it (a `batchexecute` POST, then "Élément enregistré"). Always `verify` after a reload, never trust the read-back alone.
- **The privacy step came from Twitch** and ticked three data categories; this extension declares four (the optional MyMemory contact e-mail is personally identifiable). `privacy` now ticks it too: 5 texts, 7 boxes after a reload.
- **Google Analytics 4** has no switch on a draft's listing page; switch it on once the item is published (Twitch skill, section 1c).
- **Upload the release's zips, not a local build.** Built on Windows, the zips differ from the workflow's: the CSS minifier rounds a few `lab()` colour values differently (`36.4219` against `36.422`), so two stylesheets and four hashed names change; the JavaScript is identical. The workflow's zips carry the build provenance (`gh attestation verify <zip> -R kilworks/youtube-chat-translator` passed for both) and are what an AMO reviewer rebuilds on Linux.
- **The reviewer notes said "on Windows"** for zips built on Linux: the payloads had been rebuilt on the PC from the CI zips. Fixed on the version in review with `amo.mjs notes` and the run's artefact (step 4 now takes it). The same PATCH first got HTTP 400: AMO keeps 3000 characters of approval notes; `payloads.mjs` now fails above that.
- **The 10 validator warnings**, read with an upload that creates no version: two for `data_collection_permissions` against `strict_min_version` 128, seven `innerHTML` (fixed SVG strings, Preact), one `new Function` (zod's eval probe, blocked by the MV3 CSP). All explained in the reviewer notes since that fix.
- **Results.** Chrome: `upload` SUCCEEDED 1.0.0 over the draft, `why` empty, `publish` PENDING_REVIEW, `status` "En attente d'examen" with the button greyed out. AMO: `create` validated with 0 errors and 10 warnings, created add-on 3167141 with version 1.0.0 unreviewed and its source; `listing` 3/3 locales identical; `previews store/chrome/images store/amo/previews.json` 5 added, 5 on the page.
- **After approval.** Chrome approved 1.0.0 overnight (PUBLISHED at 100 % on 2026-12-15). Done that day: GA4 on (the Twitch skill's section 1c, over CDP), the repository homepage set to the Chrome listing, the README's Chrome link. The reload 12 s after the GA4 dialog still read "Activer Google Analytics"; a read two minutes later said "Désactiver": read it again before clicking a second time. Then the "État" tab said "La publication de ce brouillon a été annulée" while `cws.mjs status` said PUBLISHED 1.0.0, as on Twitch: nothing was in review, nothing to resubmit. Left for AMO's approval: the Firefox link in the README, then `CWS_ITEM_ID=djahhidpfdeeppcjcpmmbkjhfdkhjmia AMO_SLUG=youtube-chat-translator npm run stores:verify` (exit 2 without both variables; Chrome already 4/4).
