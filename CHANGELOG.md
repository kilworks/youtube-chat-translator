# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The "…" that marks a line waiting for its translation appears after one second instead of a quarter of a second, so it no longer flashes on lines that are translated right away. In "translate on hover" mode it still comes at once, since you asked for that line.
- Options, Filters: a blocked word is also found when it is disguised. "fish" hides "fiiish", "f1sh" and "f!sh", "casino" hides "c@sino" and "casino777", and a star at the end takes everything that starts the same ("viewbot*"). Short words and real words around them are left alone.
- Options, Filters: a comma in the blocked words separates two of them. "fish, spam" on one line hid nothing, it now hides both. A list saved before is read that way too, and the comma of a number ("10,000") is left alone.
- Options, Filters: the name of a channel's emoji in the blocked words hides the messages that use it, written "stayhome" or ":stayhome:". A standard emoji is blocked by its character.
- With languages picked in the allowlist, a line whose language the extension cannot tell is now translated instead of dropped. If the service finds it is in a language you did not pick, the line is left as it is.

### Fixed

- A chat flooded with emoji costs less again: a message with no sign of an address is no longer searched for one.
- An address with an apostrophe or a quote in it ("https://example.com/a'b?token=abc") stays whole, and so does one without https when more of it follows wide punctuation ("x.com/a，b?token=abc"). Their end was sent to the translation service. A sentence around a site is still translated. The address of a channel ("youtube.com/@name") follows the same rule.
- In the writing preview, a name or an address right behind a laugh typed "www..." stays as typed ("www...@별빛"). It was sent to the translation service.
- An address followed by wide punctuation and by another https glued behind a letter ("https://example.com/a，seehttps://example.com/b?token=abc") stays whole. Its end was sent to the translation service.
- In the writing preview, a Japanese laugh typed "www..." is no longer taken for an address: the sentence behind it is translated.
- A Chinese or Japanese sentence right behind an address that starts with https or www is translated: in "https://example.com/a，太好笑了", everything up to the next space was taken for the address. Wide punctuation such as "，" "。" "！" now ends it, unless the address already has a "?" or a "#", or a "/", "?", "&", "=" or "#" follows before the next space or the next https: then it stays whole, and nothing of it is sent. A title in a pair of wide brackets, such as "C（言語）", stays in the address too.
- In the writing preview, an address that starts with www is kept up to the next space, as one with https is.
- Messages kept after a moderator deletes them: a word you block afterwards hides them too, their translation is no longer lost when the service mistakes the line for English, and changing the reading or the interface language no longer leaves the old translation or the old "Deleted" label on them (the message stays, without a translation). Blocking a word of a line no longer hides the message kept under it, turning the option on also covers the lines already on screen, the newest line is kept when it is deleted, and a line YouTube draws again beside the old one is no longer shown as deleted.
- Pausing a live and resuming it no longer stops the lines already on screen from being kept when a moderator deletes them.
- An @mention of a handle with a dash, a dot, an accent or letters of another script (Japanese, Hindi, Persian and so on) is read whole: it no longer sends the end of the handle to be translated, and a reply you write keeps it intact. A full stop right after the handle stays outside it, and so do words written right after a Latin handle in Japanese, Chinese, Korean or Thai ("@viewer1ありがとう" translates "ありがとう").
- A message removed by a moderator loses its translation too. YouTube hides the words and keeps the line, so the
  translation stayed readable under the notice.
- The writing preview follows a text you paste or cut with the mouse menu, without waiting for a key.
- The writing preview no longer translates the name of a channel's emoji, or of one of YouTube's own, as if you had typed it: the emoji stays in your message and only your words are replaced.
- An emoji between two words no longer glues them into one ("hola😮amigo" was read "holaamigo"), which the translation could not make sense of.
- A line whose translation was still on its way when you changed the reading language no longer comes back in the old language.
- With "Translate a channel only after I switch it on in the bar", the popup said "Paused on this channel" about a channel you had simply not started. It now says "Not started on this channel", with a Start button, in all 43 languages.
- A single very busy chat no longer uses up the request budget shared by all the channels you have open, and a message repeated while its translation is still on the way no longer counts against its channel's budget.
- A live opened while paused, or waiting for a manual start, now translates the lines already on screen when you resume or start it. They used to stay untranslated: only the lines that came after were read. A chat keeps its live for as long as it is open: when you move to another live, the last lines of the old chat are no longer counted for the new one, and a pause, a start or a language chosen on the old one is not carried to the new one.
- In the writing preview, an @mention or a link that holds something shaped like an emote name ("@pepeLaugh") is kept whole instead of being cut.
- A writing preview asked before you changed its language no longer lands over the one in the new language.
- In "translate on hover" mode, a reused chat row no longer keeps the "…" of the message it held before.
- When Google's answer for a group of messages cannot be read and it starts refusing them one by one, the extension leaves it alone for a moment instead of asking again at once. The other services take over meanwhile.
- A shouted "no" at the start of a sentence no longer turns it into its opposite. "nooo se me ha cortado el wifi" (my wifi went down) could be asked a second time as "no se me ha cortado el wifi" (it did not). The same goes for "nãooo", "nieee", "nuuu", "neiiin", "nooon" and the others.
- Chat slang is translated by what it means. "he is cooked", "no cap" or "this game is mid" came back as cooked food, a bottle cap and a half, "oh la vache" as "oh the cow", "que onda" as "what a wave". This covers English, and about 110 expressions in French, Spanish, Portuguese, German, Italian, Turkish, Polish, Russian, Indonesian, Japanese, Korean and Arabic. The message on screen does not change, and expressions that can also be meant literally are left as they are.
- An @name inside a sentence stays in its place in the translation. "merci à @a et @b pour le raid" came back as "@a @b thanks to and for the raid". The translation service still never sees the name, and names that open a message stay in front.
- The name of someone who already wrote in the chat, typed without its "@", stays as typed in the translation: "Bob_99", "Shadow7", or "bluemoon" for "BlueMoon". A name that is also an ordinary word ("Lucky", "honeycomb") is still translated.
- A link, even written without https ("example.com/page"), comes out of the translation exactly as it was typed, in its place in the sentence, and your glossary leaves it alone. The address of a channel ("youtube.com/@name") stays whole whatever script its name is in, and the mark that ends an Arabic, Urdu or Hindi sentence is no longer taken for the end of a link.
- A laugh no longer decides the language of a line: "abi ne bu kkkkk" was taken for Portuguese and "no puedo mas wkwk" for Indonesian. "donated 555" keeps its amount in the translation: 555 and 2333 are laughter beside Thai or Chinese only.
- Japanese typed in Latin letters, such as "nani kore yabai", is translated with Google. It came back as it was, or was read as Italian or Slovenian.
- A word shouted at its end ("letsGOOOO") is translated whole, and stays in the message you write.
- Reading in Portuguese (Portugal) gives the Portuguese of Portugal with Google: "autocarro" and "casa de banho", no longer the Brazilian "ônibus" and "banheiro".
- A line is no longer given the translation of another that differs by its question mark, its emoji or its sign ("50$" and "50€").
- A "!command" followed by a sentence in Japanese, Chinese or Thai is translated: these languages put no space between words, so the whole sentence counted as one word.
- When someone writes a message, then another, then the first one again, the first line keeps its translation after you change the reading language or the display. It was taken for a repeat of the later one and stayed untranslated.
- The waiting mark "…" no longer stays on a line that was replaced by another, and a late failure no longer writes on the wrong message.
- Coming back to a tab that was hidden no longer leaves the newest message under the edge of the chat when a translation landed in the meantime.
- The counter of the bar no longer falls back to zero when YouTube redraws the chat, and a translation you double-click to copy no longer stays pale.
- In a translation into Arabic, Hebrew or Persian, the @name a reply starts with keeps its place at the start of the sentence, on the right, and the punctuation goes to the correct end. The name used to turn the whole sentence left to right. The same goes for the writing preview and for deleted messages you keep.
- Emoji that YouTube leaves as text are never sent to be translated, those built from several signs (a flag, a keycap digit) included. A fast chat costs the page less: the language of a line is looked up once instead of three times.
- The writing preview leaves chat commands alone: "/w name message", "/ban name" or "!command text" was translated whole, name and command included. Behind "/me", or a "!command" followed by three words or more, only the sentence is translated and the command stays as you typed it. A title or a name behind "!sr", "!songrequest", "!play", "!so" or "!shoutout" is never translated, in the chat either.
- The writing preview keeps what you typed around your words: the emoji, the "!" and the capitals you add, every @name and link whichever service answers, and the name FACEIT. After a pause, "hola" then "hola 😂" still offered the translation of "hola", and Tab took the emoji out of your message.
- "amig@s" is a word for the writing preview, no longer an "@s" to keep apart, and names such as "macOS", "youTube" or "gtaRP" are no longer taken for emotes and dropped from the sentence.
- The writing preview translates a message of one Chinese or Korean character that is a word, such as "好", "对" or "네", as the chat already does.
- Writing in Japanese, Korean, Chinese, Hindi and the other languages with their own script: a short line such as "petit stream" is no longer spelled out by sound when you read in French, Spanish, Portuguese or Italian. Common stream phrases ("bon stream", "bonne année", "dommage", "que crack") are translated by what they mean.
- While the writing preview refreshes after you typed more, Tab no longer moves you out of the message box, and Escape closes the preview for good. It comes back when you type again a text you had just erased, and it stays above the message box when a menu opens elsewhere in the chat.
- Writing Japanese or Chinese with an input method: Tab, Escape and Ctrl+Enter stay with it while it is composing a word, instead of inserting or closing the preview. Korean and Vietnamese, which have no list to pick from, keep these keys for the preview, Cmd+Enter on a Mac included. In the language lists, the Enter that confirms a word no longer picks a language.
- A click on the writing preview with the right or middle button no longer replaces the message you typed. The language button in the message box comes and goes with its setting, without reloading the page.
- Options, Filters: every filter now applies to the messages already on screen, not only to the next ones: languages, lives, users, bots, minimum length and glossary. Taken off, it gives the translations back.
- Options, Filters: a blocked word is also found when its capitals are other letters ("scheiße" hides "SCHEISSE", the Turkish "sıkıcı" hides "SIKICI") and when it is written in bold or wide letters ("𝗖𝗮𝘀𝗶𝗻𝗼"). A symbol, an emoji or a flag can be blocked too.
- Options, Filters: the address of a live pasted in a list counts as its video ID, and the address of a channel in the list of users counts as its name. The ID of a live lost its capitals on its way into the list and then matched nothing: in the allowlist, it stopped every translation.
- Options, Filters: picking one variant of a language in the allowlist takes the others too. "Portuguese (Brazil)" alone let no Portuguese message through.
- One blank answer from Google among others, or a slow group of messages, no longer makes the extension give up on that service, and a server error of Google is asked again at once. DeepL is tried again as soon as you correct its key, and keeps its place in front after a message in a language it does not serve.
- When Chrome's on-device translation stops or stalls, the next line starts it again. Every line of that language used to fail until the page was reloaded.
- With translation off, resting the pointer on a line asks nothing, and the retry button no longer replaces a good translation with an error.
- Two settings changed at the same moment are both kept. A display slider is saved when you let it go, and your glossary writes "$" signs exactly as you typed them.
- The numbers in the options follow what you do: engine states, the DeepL characters of the current key, cleared cache and statistics, and a new day at midnight. The languages of the Activity tab have their names in your language.
- Options say what three settings really do: what the compose preview is, which messages in your language are still skipped, and when DeepL is used. They no longer speak of a DeepL quota by the month: the free plan gives its characters once.

### Added

- Report a wrong translation from the chat: point at a translated line and press the flag. You see the exact text, say what is wrong and what it should say, then the extension copies it and opens the right Discord channel. It sends nothing itself, and mentions and links are taken out.
- Options, About: "Report a bug" copies a form with your version, browser and engine and opens Discord. "Correct the interface text" does the same for a badly translated button.
- After 200 translated lines on a page, the chat invites you once to report wrong translations. It never asks again.
- These texts are translated in all 43 languages.
- Options, Filters: "Languages I already read". Messages in the languages you tick stay as they are, everything else is translated.
- Options, Filters: "Hide messages from blocked users", off by default. On, their messages leave the chat, those already on screen and the deleted ones kept there included. Turning it off brings them back.
- Options, Display: "Keep messages deleted by a moderator", off by default. On, a message a moderator deletes stays readable, marked "Deleted", with its words and its translation: in the line itself when YouTube marks it deleted, or with the author's name under the line before when YouTube takes it off the page. The oldest lines YouTube trims and a cleared chat keep nothing. Turning the option or the translation off removes every kept line.
- Live chat translation for YouTube live streams and their chat replay (`www.youtube.com/live_chat`, in the watch page and
  in the pop-out chat), built from Douyin Chat Translator 1.0.0 (`c155dda`).
