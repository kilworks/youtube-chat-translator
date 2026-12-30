<div align="center">

<img src="public/icons/icon128.png" alt="" width="96" height="96">

# Chat Translator for YouTube

**Read the chat of any YouTube live in your own language.**<br>
Free, no YouTube account, nothing to set up. 43 languages, in the chat and in the extension itself.

<img src="screenshots/demo.gif" alt="Spanish chat messages arrive one by one, each with its English translation underneath; then an English reply is typed, a Spanish preview appears above the message box, and Tab swaps it in" width="360">

</div>

Sister of [Kick Chat Translator](https://github.com/kilworks/kick-chat-translator),
[Twitch Chat Translator](https://github.com/kilworks/twitch-chat-translator),
[Douyin Chat Translator](https://github.com/kilworks/douyin-chat-translator) and
[Bilibili Chat Translator](https://github.com/kilworks/bilibili-chat-translator). Chrome, Brave, Edge and Firefox, by hand
until the store listings are live (see [Install](#install)).

## How it works

1. Install it and open a live on `www.youtube.com`, or its pop-out chat. A cyan bar at the top of the chat says it is on.
2. Every message gets its translation right underneath as it arrives, in your browser's language.
3. To read in another language, click the flag in that bar. The choice can be remembered per live.

Signed out, YouTube shows the chat and hides the message box. Reading therefore works without an account, and that is how
this extension was tested on real lives.

**Writing was not tested on the real site.** Type in your language, a preview shows the translation, and Tab or a click puts
it in the box. YouTube does not say which language a stream speaks, so the preview writes in English until you pick another
language from the flag beside the box. The emoji, links, `@names` and chat commands of your draft stay as you typed them,
whichever engine answers. The box itself was measured signed in (an editable block), and the whole path runs in
a real browser on a copy of it, but no draft has been written into the real one yet. If the box refuses the translation, it
is copied instead, ready for Ctrl+V. The settings also say it was not tested.

## Features

- **43 reading languages**, right to left included (Arabic, Hebrew, Persian), with regional variants kept apart
  (Brazilian and European Portuguese, Simplified and Traditional Chinese, Cantonese)
- **The extension speaks them too**: settings, popup and chat bar in all 43, picked from a menu with flags
- **Only what viewers say**: messages and Super Chats. Membership cards, stickers, the "said hi" greetings and YouTube's own
  notices (chat rules, subscribers-only mode) are never sent to an engine
- **Free out of the box** with Google Translate. Add your own free DeepL key for better European languages;
  MyMemory takes over when an engine fails or gives no answer within 8 seconds (and you can point Lingva at your own
  `https://` server)
- **On-device translation** in Chrome and Edge where the browser offers it: no network, no quota, and
  the text never leaves your computer
- **Filters**: mute users or lives, hide the messages of the users you block (off by default), hide lines containing a word,
  even disguised ("f1sh"), leave the languages you already read as they are, translate only the languages you pick, a
  glossary for names the engines mangle. A change also counts for the messages already on screen
- **Chat words**: slang that engines read word for word ("he is cooked", "que onda") is translated by what it means, and
  links, `@names` and the names of people in this chat stay as typed
- **Four display styles**: under the message, on the same line, in place of it, or only on hover
- **Pause one live** from the chat bar without stopping the others. Changing lives or updating the extension keeps open
  tabs translating, no reload
- **Start on demand**: an option leaves every new live untranslated until you switch it on from the chat bar or the
  toolbar popup
- **Keep messages deleted by a moderator** (off by default, in Display): the line stays readable, marked "Deleted", with
  its words and their translation
- **Report a wrong translation**: point at the line and press the flag. The extension copies a report, with `@mentions` and
  links taken out, and opens Discord, where you paste it. It sends nothing itself
- **Chrome, Brave, Edge and Firefox**

| Chat, translated as it scrolls | The toolbar popup |
|---|---|
| <img src="screenshots/chat.png" alt="YouTube chat where each Spanish message carries an English translation underneath, with the extension's status bar above the list" width="360"> | <img src="screenshots/popup.png" alt="The extension popup with target language, display style, the compose preview setting and the provider chain" width="340"> |

| What you type, before you send it | Pick a language, or let it pick |
|---|---|
| <img src="screenshots/compose.png" alt="The message box holding an English message, with a preview above it showing the Spanish version that will be sent" width="360"> | <img src="screenshots/languages.png" alt="A searchable grid of language flags and names" width="360"> |

<sub>Taken from the build in a chat this repository makes up: the usernames and messages are invented and the translations
are answered locally, so no real person's name ends up on this page. [How they are made](screenshots/README.md)</sub>

## Privacy

No account, no server of its own, and this version sends no statistics at all. Chat messages, and your draft while the
compose preview is on, go to the first translation provider of your list, or to the next one when it fails, and nowhere
else. In on-device only mode they go to none. Translations are cached on your device, for 72 hours by default.
The extension sends YouTube no request of its own and tells nobody which live you watch. In Chrome, Brave and Edge, a copy
installed by hand asks GitHub for the latest release tag, at most every six hours, to know whether to show its update badge.
[Details](PRIVACY.md)

## Install

The store listings are not live yet. Download the zip for your browser from the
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
The chat is a document of its own: an iframe (`#chatframe`, `/live_chat`) in the watch page, or the page itself in the
pop-out. The script runs there and nowhere else. Its elements are Polymer tags in the light DOM, found by tag name and id;
no class name is read. Measured on 2026-12-18.

| What | How it is found |
|---|---|
| The list | `yt-live-chat-item-list-renderer #item-scroller`, with the rows in `#items` |
| A message | `yt-live-chat-text-message-renderer`, or `yt-live-chat-paid-message-renderer` for a Super Chat |
| Its text | `#message`; emoji are images inside it and stay out, each read as a space so the words around it stay apart |
| Its author | `#author-name` |
| What is skipped | other tags: membership cards, stickers, engagement notices, placeholders. The "said hi" greeting is drawn exactly like a message and is known by its text, in English and French |
| Where the translation goes | `#content`, which holds the name and the message |
| The live | the 11-character video id: `v` in the address, read from the watch page when the chat is in its iframe. Read once, when the chat opens: YouTube opens a new chat document for each live. A chat opened from a channel page (`/@handle/live`), whose address never names its live, goes under one key shared by all such pages |
| The message box | `#input[contenteditable]` in `yt-live-chat-text-input-field-renderer`, drawn only for people allowed to write. A custom emoji in it is an image with `data-emoji-id`: its name is never translated, and the image stays when a translation is inserted |

The raw captures behind these choices show viewers' names, so they are not in this repository.

Translations make the list taller. A chat that thinks its reader scrolled up stops following, so the extension keeps the
list on the newest message, lets go as soon as the reader scrolls up, and follows again once they are back at the end. A
language change rewrites every translation and makes the browser move the list on its own; those moves decide nothing, so a
reader who scrolled up stays where they are ([src/content/followBottom.ts](src/content/followBottom.ts)). The list is
followed while the tab is hidden too, where a translation asked for before can still land.

When YouTube changes its page, two tools say what broke:

```bash
py -X utf8 test/e2e/youtube_live.py --langs fr,en,ja,ar   # a real live, signed out: messages and notices, per language
npx tsx scripts/dom-drift.ts --fresh                      # the snapshot it took, against the real selectors
```

The first one needs the CloakBrowser Python package and a build in `dist/`. It picks a busy live from a search (or takes
`--video <id>`), reads the chat in the watch page (or `--page popout`), switches the reading language from the bar, and fails
when a language got no translation or when a notice was translated. Its captures mask the viewers' names and stay out of git.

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

A line leaves with its links, its `@names` and the names of people seen in this chat replaced by a mark, and they are put
back where they stood. Such a name is kept without its `@` only when it cannot be a word: with a digit, an underscore or a
capital inside. Japanese typed in Latin letters goes to Google in kana.

Chat slang and abbreviations are said plainly before the line is sent, in every language that has a table (English, Korean,
Japanese, Chinese and fourteen others): "tysm for the sub" leaves as "thank you so much for the subscription". The words, their
sources and the ones left out are in [docs/chat-abbreviations.md](docs/chat-abbreviations.md). The message on screen does not
change, and "Translate slang", in the popup and in Filters, turns this off. The tables were measured on other chats, not on
real YouTube chat.

The language of a line is settled by rules first, then by a small linear model that runs in the background worker
(`public/lid/st3all-lin.bin`, 3.01 MB, checksum verified), then by the browser's own detector. No text leaves the browser
for this step. The measurements on Han-only lines, made on Twitch chat, are in
[docs/han-detection.md](docs/han-detection.md).

## Settings

Click the gear on the chat bar, or right-click the extension icon and choose Options.

- **Providers**: engine order, your DeepL key, the MyMemory contact email, a Lingva server, and the mode: cloud first (the
  default), on-device first, or on-device only (the compose preview is then off, it only knows the cloud engines)
- **Display**: target language, display style, original text and language badge, keeping messages deleted by a moderator (off by default), text size, line spacing, typeface, accent
  colour, chat theme, the compose preview (with its "not tested" note), and whether lives start on their own or on demand
- **Filters**: the slang switch, bots, users and a switch to hide their messages, lives, blocked words (one per line or separated by commas;
  whole words, disguised ones included, and a star at the end for every word that starts the same), languages you already
  read, source languages, and a glossary of replacements
- **Advanced**: cache size and lifetime, concurrent requests, a per-live rate limit, backup and restore (the file never
  holds your DeepL key, your MyMemory email or your Lingva server)
- **Activity**: messages translated, cache hits, every language seen in chat, and why each of the last 50 lines was
  translated or left alone
- **About**: this copy's version, how a message becomes a translation, and two forms to copy and paste on Discord: a bug, or
  an interface text to correct
- **Keyboard**: Alt+Shift+T turns chat translation on or off, Alt+W the compose preview. Both can be rebound in your
  browser's extension shortcuts

<details>
<summary><b>Supported languages</b>: all 43</summary>
<br>

English · French · Spanish · Portuguese · Portuguese (Brazil) · German · Italian · Dutch · Polish · Swedish · Czech · Slovak · Romanian · Russian · Ukrainian · Turkish · Arabic · Hebrew · Japanese · Korean · Chinese (Simplified) · Chinese (Traditional) · Thai · Vietnamese · Indonesian · Hindi · Finnish · Norwegian · Danish · Greek · Hungarian · Bulgarian · Catalan · Slovenian · Estonian · Lithuanian · Latvian · Persian · Bengali · Tamil · Malay · Filipino · Cantonese

</details>

## Known limits

- Writing in the chat is untested on the real site (above).
- YouTube does not tell the extension which language a stream speaks, so the compose preview starts in English. It does not
  say which game is played either, so the name of a game can be translated like a word.
- The lists read "-" and "_" as one: blocking `some-one` also blocks `some_one`.
- A blocked word also hides a line that only mentions a name with that word between "-" or ".": blocking `king` hides a
  line that says `@some-king`, not one that says `@some_king`.
- A name with "-" or "." inside is kept as typed after its "@" only. Without it, its parts are read as words.
- Settings kept per live (pause, remembered language) follow the video id. A channel's next stream has a new one.
- The greeting YouTube draws exactly like a message is recognised by its text, in English and French only. In another
  YouTube language it is translated like a message until its wording is added to `NOTICE_TEXT`.
- A message removed by a moderator loses its translation. Checked on 2026-12-24 in a real live chat by
  calling YouTube's own deletion function on a row; no moderator was seen removing one yet.
- "Keep messages deleted by a moderator" keeps only lines read while the option was on, or on screen when it was turned on. A line YouTube marks as
  deleted keeps its block in the line; a line YouTube takes off the page keeps it, with the author's name in lowercase,
  under the line before. Nothing is kept for the oldest lines YouTube trims from the top, for a cleared chat, or for a
  line right after a membership card, a sticker or a notice rather than another message. Turning the option or the
  translation off removes every kept line. Neither case has been checked on a real live chat.

## FAQ

**Messages aren't being translated.** Open the Activity tab in the settings and press "Read decisions": it lists the last
50 lines and says why each one was translated or left alone. Most skipped lines are skipped on purpose: repeats, single
characters, only emoji or laughter, or already in your reading language. If the tab shows nothing at all, the extension is
not seeing the chat: run the live tool above, or open an issue.

**The chat bar says "Chat in your language".** The first lines needed no translation. It goes back to "Translating" by itself.

**The chat bar says "Translation failed".** No translation service answers. The extension tries again by itself, every 40 seconds
on a quiet chat.

**The chat bar says "Not translated here".** Your lists leave this live out. The popup has a button to Filters.

**A small filter mark appeared in the chat bar.** Your source language allowlist left 3 of the last 10 lines untranslated.
The popup links straight to that list.

**There is no button to choose the language I write in.** It sits beside the message box, which YouTube only shows to people
signed in and allowed to write.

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

Beyond the unit tests, 47 offline gates load the built extension into a real browser, drive it and assert what it does, with
a YouTube page and the translation engine both answered locally (`test/e2e/youtube-dom.mjs`, cut from the recon). They need
Playwright, which is deliberately not a dependency: point `UX_KIT` at a folder whose `node_modules` holds it, or run
`npm i -D playwright`.

```bash
node test/e2e/run-gates.mjs --headless          # all the offline gates, no window
node test/e2e/store-shots-fixture.mjs --gif     # the store images, the images of this page and its GIF
node scripts/dom-drift-selftest.mjs             # proves the drift check can turn red
```

One more check opens the Firefox build in a real Firefox, headless. It needs Firefox, geckodriver and openssl, not Playwright,
and leaves the Firefox bundle in `dist/`: run `npm run build` again before the commands above.

```bash
npm run build:firefox && node test/e2e/firefox-load.mjs
```

`translate-seventv` belongs to the shared list of gates and measures nothing here: it says so and passes. To try a build by hand without waiting for a busy live, paste `scripts/youtube-fake-chat.js` in the console of a
pop-out chat: it adds made-up rows the extension reads like real ones.

### Files shared with the other extensions

The files listed in [shared.sha256](shared.sha256) come from the source common to the SOOP, Bilibili, YouTube and Douyin
extensions: engines, cache, language detection, settings, popup, options, most tests. Never edit one here: the fix is made in
the common source, whose tool writes the files and their SHA-256 in each repository. On every pull request
(`.github/workflows/sister.yml`), the check fails when one of them was changed or removed by hand:

```bash
sha256sum --check --quiet shared.sha256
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

[MITNC-1.0](LICENSE): the MIT terms for everyone except Anthropic, PBC, which gets no rights. Source available, not OSI open source. Not affiliated with YouTube or Google.
