# Privacy Policy: Chat Translator for YouTube

_Last updated: 2026-12-26_

Chat Translator for YouTube is an independent project. It is not affiliated with or endorsed by YouTube or Google.

## What we collect

**Nothing, unless you say yes.** There is no account, no login and no server of
ours. The extension does not collect personal data.

### Optional anonymous usage statistics (off by default)

**This version sends none, whatever you answer**: no statistics account is set up for it. What follows is
what a later version would send, and only after a yes.

The extension asks once whether you want to share anonymous usage statistics.
They stay off unless you accept (Chrome and other Chromium browsers: the question
shown once under the chat bar, the popup, or Options > About; Firefox: an optional "technical and interaction data"
choice in Firefox's own prompt, which this version does not request). You can turn them
off at any time, and the day being counted is deleted when you do.

If you accept, once a day the extension sends one request to Google Analytics
(`www.google-analytics.com`, Measurement Protocol) with two events containing only:

- extension version, browser name, interface language, target language and
  engine mode;
- whether the browser has an on-device translator, and three fields about chat
  extensions that exist on other sites, always "no" here;
- how many translations were shown, by engine (on-device, Google, DeepL, other,
  cache), how many provider errors happened, and how many chat lines were
  skipped;
- why those lines were skipped, as five counts: already in your language,
  answered unchanged by the engine, filtered (duplicates, bot commands, too
  short or too long, only emoji or slang), left out by your own rules (blocked
  users, bots or channels, language list, glossary), and no on-device model for
  the language;
- how many compose sessions and previews were shown, inserted and dismissed;
- the median and 95th percentile time a cloud translation took that day;
- a random identifier generated on install, so a day is counted once per install.

It **never** contains message text, usernames, channel names, anything you
type, your DeepL key or your browsing history. Google says Google Analytics 4
does not log or store IP addresses; it derives an approximate country from the
request. Firefox older than version 140 has no built-in consent for this, so
nothing is ever sent there.

## What gets sent off-device

### Chat text and drafts, to the translation engines in your list

To translate a chat message, its **text content** (after the extension sets
aside emoji, URLs, and `@mentions`) is sent to the first translation provider
of your list. If that one fails, the next one in the list receives the same
text. The default list is Google Translate, then MyMemory. The same goes for the message you are typing while the compose
preview is on (it is on by default; turn it off in the popup or with Alt+W and
your drafts go nowhere):

| Provider | Endpoint | Sends |
|---|---|---|
| Google Translate | `translate.googleapis.com` | text only |
| DeepL | `api-free.deepl.com` or `api.deepl.com` | text + your DeepL API key |
| MyMemory | `api.mymemory.translated.net` | text only (plus your optional contact email if you enter one) |
| Lingva (optional, off by default) | your own `https://` instance | text only |

The default engine mode is cloud first: chat text goes to the providers above, and on-device translation steps in only if they fail. Choose "On-device only" in the options and neither chat text nor your drafts leave your device: chat is translated by the browser's own models, and the compose preview is off. The preview is also off, and sends nothing, while translation is paused or not started in a room.

### Nothing about the live you watch

The extension asks YouTube for nothing and tells no service which live you are
watching: it reads the page your browser already loaded.

### Updates

A copy installed by hand (not from a store) asks `api.github.com` for the
latest release tag of the project, at most every six hours, to know whether to
show its update badge. The request carries no query, no body and nothing that
identifies you. Copies installed from a store skip it.

### Everything else

Apart from the translations and the update check above (and an optional MyMemory contact email if you enter one), we
never send: usernames, badges, timestamps, your IP (beyond what the browser
sends to any HTTP endpoint), or any other metadata.

### Reports you post on Discord

The flag on a translated line and the "Help out" buttons in the options copy a
text to your clipboard and open Discord. The extension sends nothing: you see
the text, and you decide whether to paste it. A line report holds the message,
its translation, both languages, the engine and the extension version, with
mentions and links removed. A rule finds them, and part of an unusual name can
stay. **A name written without its `@` is not removed**, in the line, in its
translation or in what you type under "What it should say": nothing tells it
apart from an ordinary word. Read the text, and take out any name left in it,
before you post it. A bug form holds your version, browser,
engine, reading language and display style. What you post there is public.

## What we store locally

These pieces of data live in your browser's extension storage:

- Your preferences (target language, display style, providers, filters, and
  per-channel choices such as a remembered reading language or a paused
  channel). They sit in the browser's synced extension storage: if you turned
  on your browser's sync, the browser itself (Google or Mozilla) copies them to
  your other devices. We never see them.
- Your DeepL API key and your MyMemory contact e-mail, if you add them. They stay
  on this device, are never synced, and a settings export never contains them.
  In Chrome and Edge the extension also closes its storage to the
  scripts it runs inside YouTube pages, so a page cannot read them; Firefox has no
  such control, and there they are protected by the extension's own message checks
  only. Neither does an export hold your Lingva server or the channels you
  watched; the lists you wrote yourself (blocked words, blocked users, glossary)
  are in it.
- A cache of recent translations (text + translation pair), keyed by text, on
  this device. It holds chat messages, without usernames or live. Entries are deleted after the age and count set in the
  options (72 hours and 15,000 entries by default), checked once a day. What you type for the compose preview is not
  stored there: its translations stay in the page and go when you close it.
- A daily counter of how many requests you made, broken down by provider,
  detected language and channel. It stays on this device.
  The popup shows the counter and you can reset it.

You can wipe everything from the extension's options page ("Clear translation
cache", "Reset usage stats", "Reset all settings to defaults") or by removing
the extension.

## Third-party providers

Each provider has its own privacy policy. We are not affiliated with any of
them. Read theirs if you care:

- DeepL: <https://www.deepl.com/privacy>
- Google: <https://policies.google.com/privacy>
- MyMemory: <https://mymemory.translated.net/doc/usagelimits.php>
- Lingva: depends on the instance you enter (there is no default server).

## Permissions

- `storage`: to save your preferences and cache.
- `alarms`: to keep the service worker alive briefly during bursts of chat, and
  to schedule the update check, the daily statistics count and the daily cache
  cleanup.
- `scripting`: once, when the extension is installed or updated, to load its
  own content script into www.youtube.com tabs already open, so they keep translating
  without a reload; and each time you insert a translation into the message
  box, to run one packaged function in the YouTube page that writes the text
  there. It runs nothing else, and nowhere but www.youtube.com.
- `host_permissions` for `www.youtube.com`: to read chat and write translations
  into it. For the translation provider endpoints above: to call the translators. The update check needs no
  permission: GitHub's API answers requests from any origin.

We do not request the `tabs` or `<all_urls>` permission.

## Contact

Open an issue at <https://github.com/kilworks/youtube-chat-translator/issues>.
