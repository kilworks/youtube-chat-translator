# Chat Translator for YouTube: user guide

Read the chat of a YouTube live in your language, as it arrives, without a YouTube account. This
guide gets you from zero to translated chat in a few minutes. No coding needed.

---

## Quick start (3 steps)

1. **Install** the extension (see below).
2. Open any live on **www.youtube.com**. A bar appears at the top of the chat: **Translating**.
3. That's it. Messages in other languages now show a line in your language underneath.

> On **Chrome/Edge** it can run fully **on the device** (free, no quota).
> On **Brave** (or for the best European languages anywhere), add a **free DeepL key**: see
> ["Best quality"](#best-quality-free-deepl-key) below.

---

## Install

### Chrome / Brave / Edge

You load it as an "unpacked extension".

1. Unzip `youtube-chat-translator-...-chromium.zip` to a folder you'll keep.
2. Open your browser's extensions page:
   - **Chrome**: `chrome://extensions`
   - **Brave**: `brave://extensions`
   - **Edge**: `edge://extensions`
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the **unzipped folder** (the one containing `manifest.json`).
5. (Optional) Pin the icon so it's always visible.

Open a YouTube live and you're ready.

### Firefox (128+)

1. Unzip `youtube-chat-translator-...-firefox.zip`.
2. Open **`about:debugging#/runtime/this-firefox`**.
3. Click **Load Temporary Add-on...** and select the **`manifest.json`** in the unzipped folder.
4. Open a YouTube live: you're ready.

> **Temporary install:** Firefox removes it when you restart the browser. Requires **Firefox 128+**.

---

## Using it

### Where it works

The live chat beside the video on `www.youtube.com`, and the same chat in its own window (Pop out chat),
signed in or not. The phone app is not covered.

### The bar at the top of chat

- **Translating** means it is on.
- Its buttons set the language you read in, pause or resume this live only, and open the **Options** (gear).

### Where translations show

Under each message written in another language, by default:

> **someone**: esa jugada ha sido increíble
> that play was incredible

You always keep the original message. Emoji stay as they are. Super Chats are
translated too. Membership cards and YouTube's own notices are left as they are.

### Re-translate a message

Hover a translation and click the small **⟳** to translate it again (handy if a result looks off:
it asks again, ignoring the cache).

### Report a wrong translation

Hover a translation and click the small **⚑** above the ⟳. A box shows the exact text of the report, with @mentions and
links taken out. Say what is wrong, and what it should say if you know. **Copy and open Discord** copies that text and opens
the right channel, where you paste it. Nothing is sent before that, and what you post there is public.

### Write in the chat

> **Not tested with a real account.** Writing in YouTube chat requires a YouTube account, and this part was
> built and checked without one. Signed out, YouTube shows no message box and the extension adds nothing.

Type in your own language. A preview above the message box shows your message in English: YouTube does not say
which language a stream speaks. Pick another language from the flag beside the box. Press **Tab** or
click the preview, and that version replaces what you typed. **Ctrl/Cmd+Enter** always inserts it. Your emoji,
links, @names and chat commands ("!sr ...") stay as you typed them. Nothing is ever sent for you: you press send.

### Keyboard

- **Alt+Shift+T** turns chat translation on or off.
- **Alt+W** turns the compose preview on or off.

Both can be changed in your browser's extension shortcuts page.

---

## Choose your language and look

Open **Options** (the gear on the bar, or right-click the icon and choose Options).

- **Display tab**
  - **Translate everything to**: the language you read in.
  - **Display style**: under the message (default), on the same line, in place of it, or only on hover.
  - Toggles for keeping the original, showing the language badge, and more.

---

## Best quality: free DeepL key

DeepL gives the nicest translations for European languages. The key is **free**; it takes about
2 minutes to create.

1. Go to **<https://www.deepl.com/pro-api>** and sign up for the free API plan.
   - What the free plan covers is set by DeepL and has changed: new accounts get 1,000,000 characters in total, not per month. Check the page when you sign up.
2. Copy your **Authentication Key**.
3. In the extension, open **Options, Providers**:
   - Paste the key into **DeepL, API key**.
   - If the key ends with **`:fx`**, set **Plan = Free (api-free.deepl.com)**.
   - In **Cloud engines**, click **+ DeepL** and move it to the top with the up arrow.
4. Done: chat now translates through DeepL.

> No key? It still works with **Google** and **MyMemory** (free, no signup), just with stricter
> limits in very busy chats.

---

## On-device translation (Chrome / Edge)

If your browser has it (Chrome and Edge 138 and later; **Brave disables it**), you can translate
**locally, with no key, no quota and no network**:

1. **Options, Providers, Engine**: pick **"On-device first"** (the default is cloud first) and keep **"Enable on-device translation"** on.
2. The first time a language appears, click the **"Local"** chip on the chat bar (or the language
   button in Options) to download its model **once**.
3. After that, that language translates on your computer.

Where it isn't available, the extension uses the cloud chain instead. Nothing to do.

---

## Handy options

In **Options**:

- **Filters**: skip bots, mute users or lives, hide the messages of the users you block, hide lines containing
  a word even when it is disguised ("f1sh"), leave the languages you already read as they are, or translate only
  the languages you pick. *(Leave these empty if you want everything translated.)*
- **Advanced**
  - **Pause when tab is hidden** (on by default): background tabs don't translate, so they never
    spend your DeepL quota while you're not watching.
  - Cache size, speed, per-live limit, backup and restore.
  - **Reset all settings to defaults**: fixes any odd state in one click.

---

## Nothing is translating?

Run down this list:

1. **Does the bar say Translating?** If it says **"Translation off"**, press the play button on the bar to turn it on.
2. **Is this live paused?** The pause button on the bar is per live. A live is the 11 characters after
   `v=` in the address, and the lists in **Filters** take those characters, not a channel name.
3. **Are you watching the tab?** Background tabs pause by design. Bring the tab to the front.
4. **Filters**: if you set a live allowlist or a source-language allowlist earlier, it may be
   hiding everything. Clear them, or use **Options, Advanced, Reset all settings to defaults**.
5. **Same language**: messages already in your target language aren't translated.
   The bar then says **"Chat in your language"**.
6. **DeepL not used?** Make sure the key is pasted **and** DeepL is in the chain (Options,
   Providers), with **Plan = Free** for an `:fx` key.

---

## Privacy

- No account with us and **no server on our side**.
- On-device only mode: nothing leaves your computer, and the preview of your own messages is off.
- Otherwise a message's text goes **only** to the translators in your list, the next one when the first fails, only to be translated.
- No usage statistics: this version sends none and never asks.

Full details in [PRIVACY.md](PRIVACY.md).

---

Questions or bugs: open an issue on the GitHub repository.
