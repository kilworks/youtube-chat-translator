<div align="center">

<img src="public/icons/icon128.png" alt="" width="96" height="96">

# Chat Translator for YouTube

**Read the chat of any YouTube live in your own language.**<br>
Free, no YouTube account, nothing to set up. 43 languages, in the chat and in the extension itself.

<img src="screenshots/demo.gif" alt="Chinese chat messages arrive one by one, each with its English translation underneath; then an English reply is typed, a Chinese preview appears above the message box, and Tab swaps it in" width="360">

</div>

Sister of [Kick Chat Translator](https://github.com/kilworks/kick-chat-translator) and
[Twitch Chat Translator](https://github.com/kilworks/twitch-chat-translator). On the
[Chrome Web Store](https://chromewebstore.google.com/detail/youtube-chat-translator-by/djahhidpfdeeppcjcpmmbkjhfdkhjmia)
for Chrome, Brave and Edge. The Firefox listing is in review: until it is live, load the zip by hand (see
[Install](#install)).

## How it works

1. Install it and open a live on `www.youtube.com`. A cyan bar at the top of the chat says it is on.
2. Every message gets its translation right underneath as it arrives, in your browser's language.
3. To read in another language, click the flag in that bar. The choice can be remembered per room.

Signed out, YouTube shows the chat and hides the message box. Reading therefore works without an account, and that is
how this extension was built and tested.

**Writing was not tested on the real site.** YouTube only lets people write with a YouTube account, created in its phone
app. The compose path is complete (type in your language, a preview shows the Chinese version, Tab or a click puts it in
the box) and is covered by tests in a real browser on two made-up message boxes, a text area and an editable block, but
nobody has sent a real message with it yet. If the box refuses the translation, it is copied instead, ready for Ctrl+V.
The settings also say it was not tested.

## Features

- **43 reading languages**, right to left included (Arabic, Hebrew, Persian), with regional variants kept apart
  (Brazilian and European Portuguese, Simplified and Traditional Chinese, Cantonese)
- **The extension speaks them too**: settings, popup and chat bar in all 43, picked from a menu with flags
- **Only what viewers say**: arrivals, likes, gifts, follows and the room rules, which YouTube draws among the messages, are
  never sent to an engine
- **Free out of the box** with Google Translate. Add your own free DeepL key for better European languages;
  MyMemory takes over when an engine fails or gives no answer within 8 seconds (and you can point Lingva at your own
  `https://` server)
- **On-device translation** in Chrome and Edge where the browser offers it: no network, no quota, and
  the text never leaves your computer
- **Filters**: mute users or rooms, hide lines containing a word, translate only the languages you pick, a glossary for
  names the engines mangle
- **Four display styles**: under the message, on the same line, in place of it, or only on hover
- **Pause one room** from the chat bar without stopping the others. Changing rooms or updating the extension keeps open
  tabs translating, no reload
- **Start on demand**: an option leaves every new room untranslated until you switch it on from the chat bar or the
  toolbar popup
- **Chrome, Brave, Edge and Firefox**

| Chat, translated as it scrolls | The toolbar popup |
|---|---|
| <img src="screenshots/chat.png" alt="YouTube chat where each Chinese message carries an English translation underneath, with the extension's status bar above the list" width="360"> | <img src="screenshots/popup.png" alt="The extension popup with target language, display style, the compose preview setting and the provider chain" width="340"> |

| What you type, before you send it | Pick a language, or let it pick |
|---|---|
| <img src="screenshots/compose.png" alt="The message box holding an English message, with a preview above it showing the Chinese version that will be sent" width="360"> | <img src="screenshots/languages.png" alt="A searchable grid of language flags and names" width="360"> |

<sub>Taken from the build in a room this repository makes up: the usernames and messages are invented and the translations
are answered locally, so no real person's name ends up on this page. [How they are made](screenshots/README.md)</sub>

## Privacy

No account, no server of its own, and this version sends no statistics at all. Chat messages, and your draft while the
compose preview is on, go to the first translation provider of your list, or to the next one when it fails, and nowhere
else. In on-device only mode they go to none. Translations are cached on your device, for 72 hours by default.
The extension sends YouTube no request of its own and tells nobody which live you watch. In Chrome, Brave and Edge, a copy
installed by hand asks GitHub for the latest release tag, at most every six hours, to know whether to show its update badge.
[Details](PRIVACY.md)

## Install

Chrome, Brave, Edge 111+: install it from the
[Chrome Web Store](https://chromewebstore.google.com/detail/youtube-chat-translator-by/djahhidpfdeeppcjcpmmbkjhfdkhjmia),
which keeps it up to date. Firefox 128+: the addons.mozilla.org listing is in review, so load the zip by hand for now.

To load it by hand, download the zip for your browser from the
[latest release](https://github.com/kilworks/youtube-chat-translator/releases/latest) and unzip it, or build both with
`npm run package:all` (see [Development](#development)).

- Chrome, Brave, Edge 111+ (`youtube-chat-translator-<version>-chromium.zip`): open `chrome://extensions`, turn on
  Developer mode, click Load unpacked, pick the folder.
- Firefox 128+ (`youtube-chat-translator-<version>-firefox.zip`): open `about:debugging#/runtime/this-firefox`, click
  Load Temporary Add-on, pick `manifest.json`. Firefox forgets a temporary add-on when it restarts.

A copy installed this way does not update itself. In Chrome, Brave and Edge its icon shows a badge when a newer release
exists, and the popup links to it. The Firefox build never checks.

## How it reads YouTube

Everything that depends on YouTube's page is in one file, [src/content/platform/youtube.ts](src/content/platform/youtube.ts).
YouTube ships hashed class names (`NkS2Invn`, `v8LY0gZF`) that change with its builds, so that file names none of them: it
reads the stable `webcast-chatroom*` classes and the structure.

| What | How it is found |
|---|---|
| The list | `.webcast-chatroom___list`, a virtual list that keeps about twenty rows, each placed under a `[data-index]` |
| A message | `.webcast-chatroom___item`, except the like and arrival strip, which carries `___bottom_message` |
| Its text | the `___content-with-emoji-text` runs; emoji are images beside them and stay out |
| Its author | the run ending in a full-width colon just before the body. Signed out, YouTube masks names (`Y*****`): a masked name is read as no name |
| Notices drawn as messages | the whole text: `关注了`, `为主播点赞了`, or a gift with its count (`送出了 1 个…`, `送出… x10`) |
| Where the translation goes | the block that holds the name and the body, so "same line" and "in place" stay on the author's line |
| The room | the number in the address. Its language is always Chinese, which settles lines written only with Han characters |
| The message box | a text area or an editable block, in the places community userscripts name, never seen: see [How it works](#how-it-works) |

In the rooms measured the list replaced 18 to 25 of its rows every 30 seconds. The raw captures behind these choices show
viewers' names, so they are not in this repository.

Translations make the list taller. YouTube then takes the reader for someone who scrolled up and holds new messages behind a
`1 条新消息` button, so the extension keeps the list on the newest message, lets go as soon as the reader scrolls up, and
follows again once they are back at the end. A language change rewrites every translation and makes the browser move the
list on its own; those moves decide nothing, so a reader who scrolled up stays where they are
([src/content/followBottom.ts](src/content/followBottom.ts)).

When YouTube changes its page, two tools say what broke:

```bash
py -X utf8 test/e2e/youtube_live.py --langs fr,en,ja,ar   # a real live, signed out: messages and notices, per language
npx tsx scripts/dom-drift.ts --fresh                      # the snapshot it took, against the real selectors
```

The first one needs the CloakBrowser Python package and a build in `dist/`. It picks a busy room from the home page (or
takes `--room <address>`), switches the reading language from the bar, and fails when a language got no translation or when
a notice was translated. Its captures mask the viewers' names and stay out of git.

## Translation engines

When one provider fails, the next takes over. The order is yours to set.

| Provider | Key | Note |
|---|---|---|
| Google | none | the default, works out of the box |
| DeepL | free | best on European languages, with a [free key](https://www.deepl.com/pro-api): new accounts get 1 million characters in total |
| MyMemory | none | fallback (an optional contact email in Options raises the free limit from 5,000 to 50,000 words a day) |
| Lingva | none | optional fallback, off by default; add your own `https://` Lingva server in Options to enable it |

Chromium's built-in translator needs no network and no quota. Chrome and Edge 138 and later can offer it, though not every
copy does, and each language pair needs its model downloaded once, with one click from the bar. Firefox does not have it.
Wherever it is missing, the cloud chain takes over.

The language of a line is settled by rules first, then by a small linear model that runs in the background worker
(`public/lid/st3all-lin.bin`, 3.01 MB, checksum verified), then by the browser's own detector. No text leaves the browser
for this step. The measurements on Han-only lines, made on Twitch chat, are in
[docs/han-detection.md](docs/han-detection.md).

## Settings

Click the gear on the chat bar, or right-click the extension icon and choose Options.

- **Providers**: engine order, your DeepL key, the MyMemory contact email, a Lingva server, and the mode: cloud first (the
  default), on-device first, or on-device only (the compose preview is then off, it only knows the cloud engines)
- **Display**: target language, display style, original text and language badge, text size, line spacing, typeface, accent
  colour, chat theme, the compose preview (with its "not tested" note), and whether rooms start on their own or on demand
- **Filters**: bots, users, rooms, keywords (matched as whole words), source languages, and a glossary of replacements
- **Advanced**: cache size and lifetime, concurrent requests, a per-room rate limit, backup and restore (the file never
  holds your DeepL key, your MyMemory email or your Lingva server)
- **Activity**: messages translated, cache hits, every language seen in chat, and why each of the last 50 lines was
  translated or left alone
- **About**: this copy's version and how a message becomes a translation
- **Keyboard**: Alt+Shift+T turns chat translation on or off, Alt+W the compose preview. Both can be rebound in your
  browser's extension shortcuts

<details>
<summary><b>Supported languages</b>: all 43</summary>
<br>

English · French · Spanish · Portuguese · Portuguese (Brazil) · German · Italian · Dutch · Polish · Swedish · Czech · Slovak · Romanian · Russian · Ukrainian · Turkish · Arabic · Hebrew · Japanese · Korean · Chinese (Simplified) · Chinese (Traditional) · Thai · Vietnamese · Indonesian · Hindi · Finnish · Norwegian · Danish · Greek · Hungarian · Bulgarian · Catalan · Slovenian · Estonian · Lithuanian · Latvian · Persian · Bengali · Tamil · Malay · Filipino · Cantonese

</details>

## Known limits

- Writing in the chat is untested on the real site (above).
- Signed out, YouTube masks viewers' names, so muting a user only works on the names you can see.
- The notices YouTube draws exactly like a message are recognised by their text. A new wording would be translated until
  it is added to `NOTICE_TEXT`.
- No deletion mark was seen on YouTube: if a message is removed from the list, its translation goes with the row, but a
  message only marked as deleted would keep it.

## FAQ

**Messages aren't being translated.** Open the Activity tab in the settings and press "Read decisions": it lists the last
50 lines and says why each one was translated or left alone. Most skipped lines are skipped on purpose: repeats, single
characters, only emoji or laughter, or already in your reading language. If the tab shows nothing at all, the extension is
not seeing the chat: run the live tool above, or open an issue.

**The chat bar says "Not translated here".** Your room lists leave this room out. The popup has a button to Filters.

**A small filter mark appeared in the chat bar.** Your source language allowlist left 3 of the last 10 lines untranslated.
The popup links straight to that list.

**There is no button to choose the language I write in.** It sits beside the message box, which YouTube only shows to people
signed in.

## Development

```bash
git clone https://github.com/kilworks/youtube-chat-translator.git
cd youtube-chat-translator
npm ci
npm run release:check    # typecheck, lint, unit tests, build: the gate every package goes through
npm run build:firefox    # Firefox build, same dist/ folder
npm run package:all      # both zips, in release/
npm run dev              # HMR
npm run icons            # the PNG icons, from the SVG
```

Stack: Manifest V3, Vite 8, TypeScript 7, Preact 11, Tailwind 4, built on Node 26.

Beyond the unit tests, 43 offline gates load the built extension into a real browser, drive it and assert what it does, with
a YouTube page and the translation engine both answered locally (`test/e2e/youtube-dom.mjs`, cut from the recon). They need
Playwright, which is deliberately not a dependency: point `UX_KIT` at a folder whose `node_modules` holds it, or run
`npm i -D playwright`.

```bash
node test/e2e/run-gates.mjs --headless          # all the offline gates, no window
node test/e2e/store-shots-fixture.mjs --gif     # the store images, the images of this page and its GIF
node scripts/dom-drift-selftest.mjs             # proves the drift check can turn red
```

`translate-seventv` belongs to the shared list of gates and has no object here (7TV does not exist on YouTube): it says so and
passes. To try a build by hand without waiting for a busy room, paste `scripts/youtube-fake-chat.js` in the console of a
live: it adds made-up rows the extension reads like real ones.

### Files shared with the sister extensions

The 326 files listed in [sister.txt](sister.txt) are the same byte for byte in Twitch Chat Translator: engines, cache,
language detection, settings, popup, options. Never edit one here: fix it there, then copy it. The check compares the two
(also on every pull request, `.github/workflows/sister.yml`):

```bash
node scripts/sister.mjs check ../twitch-chat-translator
```

What belongs to YouTube alone: the platform layer, the chat script that drives it, the message box writer
(`src/background/youtubeWrite.ts`), the colours, the interface texts and the tools above.

### Texts and releases

Interface strings live in `src/shared/i18n/` (popup and options, keyed by the English text) and `src/content/i18n/` (chat
bar, keyed by id with the English text as the fallback), one file per language; tests hold every file to the full key set.

Store texts live in [store/](store/README.md), in English only. The store scripts refuse to run without
`CWS_ITEM_ID` and `AMO_SLUG`: they must never fall back on a sister's listing. A version tag
makes CI build and check the zips, create the GitHub release and sign their provenance. To report a vulnerability, see
[SECURITY.md](SECURITY.md).

## License

MIT. Not affiliated with YouTube or Google.
