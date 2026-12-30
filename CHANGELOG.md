# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- "Translate slang", in the popup and in Filters: on, slang and abbreviations are put in plain words before the translation, in every language that has a table; off, messages are translated as typed. It is on for everyone at first, and takes effect at once.

### Changed

- The "…" that marks a line waiting for its translation appears after one second instead of a quarter of a second, so it no longer flashes on lines that are translated right away. In "translate on hover" mode it still comes at once, since you asked for that line.
- Options, Filters: a blocked word is also found when it is disguised. "fish" hides "fiiish", "f1sh" and "f!sh", "casino" hides "c@sino" and "casino777", and a star at the end takes everything that starts the same ("viewbot*"). Short words and real words around them are left alone.
- Options, Filters: a comma in the blocked words separates two of them. "fish, spam" on one line hid nothing, it now hides both. A list saved before is read that way too, and the comma of a number ("10,000") is left alone.
- Options, Filters: the name of a channel's emoji in the blocked words hides the messages that use it, written "stayhome" or ":stayhome:". A standard emoji is blocked by its character.
- With languages picked in the allowlist, a line whose language the extension cannot tell is now translated instead of dropped. If the service finds it is in a language you did not pick, the line is left as it is.

### Fixed

- Popup, with "Translate a channel only after I switch it on in the bar": a channel you started, then paused from the bar, reads "Paused on this channel" with Resume, not "Not started". Resume takes one click on a channel you had also paused before choosing that option. In Chinese and Cantonese, the card names the channel with the same word in both cases.
- English slang read by the words around it: "drop W to reset Q" names a key, "smurfing this game" is dominating it, "alr spoke about it" is already, "make ure" is make sure. A name, a thing or a word cut by an emote stays as typed ("on np", "tmi list", "L OMEGALUL SER").
- Popup: in the longest languages (Tamil), the popup could pass its 600 px and scroll. Options, About: a long word no longer runs out of its card at high zoom.
- A draft whose command is glued to its sentence ("!tts:hola amigo", "!加油，大家") kept the first words, or all of it, out of the translation. The command now ends where its letters do.
- A draft lost part of a word with an accent and an inner capital, and a game with its number: "ÇokGüzel bir gün" and "csGO2 tonight" now stay whole.
- "thats ure problem" and "is that ure dog" were read as "you're". They now give "your".
- After an outage, a line refused for itself (no translation for it) cancelled the retry already on its way: on a quiet chat, the lines left untranslated were not asked again.
- The bar read "Translating" on a chat where nothing was translated. It now says "Chat in your language" when the first lines need no translation, and "Translation failed", with a grey dot, while no translation service answers.
- "Retrying shortly" was not true on a quiet chat: a refused line waited for another message. One line now tries again on its own every 40 seconds until a service answers.
- Some translations ended with a blank line, and so did lines marked "Translation failed": the retry arrow, hidden until you point at the line, went to a line of its own. The arrow and the report flag now appear just above the end of the translation.
- When the services answered "too many requests" on a quiet chat, every line said "Translation failed" while the bar went on saying "Translating". After three such lines in a row, the bar says so too.
- "Translation failed" on the bar was cut to a few letters when the on-device button came beside it, "Не…" in Russian. It now has a line to itself.
- An English chat held about 40 MB of memory for the slang rules and froze for a moment on its first lines.
- A line that is only 主播 (the streamer) came back in French as "banderole" and in Spanish as "serpentina".
- English slang read with the words beside it: "bro cannot calculate smh" came back in German as "bro cannot count with disappointments", "L mods" as a loss, "yo what is this" with "yo" left as typed. They are now set apart or said plainly, and so are "tuff", "dis", "bout to" and "chat" when viewers are called.
- English slang that came back wrong: "hard af" as "dur comme de la merde", "my goat" as the animal or a broken phrase, "he is so locked in" as locked up, "he looks sus" as wary, and "ig" for Instagram as "I guess". "Ight" and "srsly" are said in full.
- Chat slang and abbreviations in Spanish, Portuguese, German, Russian and Polish, and a few in Turkish, are understood inside a sentence: "wey" came back as "wow", "скок" (how much) as "jump", "beka" (funny) as a burp, and the German "nd" lost the "not" of its sentence.
- Chat slang in Japanese, Korean, Chinese, Vietnamese, Thai and Indonesian is said plainly before the translation: 主播 (a streamer) came back as "anchor", 방종 (the end of the stream) as "self-indulgence", 鯖 (a server) as "mackerel", and `thua r` (lost already) as "lose r".
- The words of a live stream are understood in English: "tysm for the sub" came back in French as "tysm pour le sous", and now thanks for the subscription. Subtitles, a player sent in and the sandwich stay what they are.
- About sixty more English abbreviations ("g2g", "otw", "fkn", "deadass"), and slang written in full ("bet", "stop yapping", "he is crashing out") where the line shows the chat sense: "I bet 5 bucks" goes as typed.
- "i gtg see you tomorrow" was read as "I must go see you tomorrow".
- A small "w" inside an English sentence was read as a win: "come chat w me" is now "with me", and "max w first" stays a key. "She milked a goat" is about the animal again, and a site, a name, a command or an emote that holds an abbreviation is left alone.
- Some fifty more English chat abbreviations are spelled out before the translation: "idgaf what he says" came back in French as "idgaf ce qu'il dit", and now as "Je m'en fous de ce qu'il dit".
- They are read alone too: "wdym" was taken for Polish and came back as "smoke". The letters that are a word elsewhere (`ty` in Czech, `hru`, `kys` in Danish) count only in a line or on a channel in English.
- Korean typed by its first consonants ("승급 ㅊㅋㅊㅋ", "다들 ㅎㅇ") is translated, where it came back as "lol" or "haha". "ㅈㅅ" is said as an apology only alone or behind a few set reasons: it is also short for suicide. About thirty Japanese and five Korean chat lines are too: "おつです", "それは草", "こんちゃ", "킹받네", also with a laugh glued behind.
- Chat spelling of five more languages is understood: some fifty words such as "vcs", "vdd" (Portuguese), "mtn", "jsuis" (French), "gwn", "idd" (Dutch), "knk", "geliyo" (Turkish) and "nush", "bn" (Romanian) are written in full before the translation. Only in a message surely in that language, and never in a name, a link or a command. The message on screen stays as typed.
- In the writing preview, words in Chinese, Japanese, Korean or another script written without spaces, glued behind a bare www address ("www.example.comで見て"), are translated. With a path, a query, a fragment or a sign-in, nothing of it is sent.
- A line MyMemory reads as Traditional Chinese is badged as such, and no longer as Simplified Chinese.
- The tooltip of a line left for being too short is written in the language of the chat, and no longer in English.
- One stored setting this version cannot read, written by a newer version on another synced device or damaged, no longer resets all the others. It stays in sync as it was until you change that setting.
- Damaged counters no longer stop translations: what cannot be read counts from zero.
- The bar's power button works while translation is off everywhere, and says that it turns it on everywhere. What you paused stays paused. In manual start it also turns on what you had paused before.
- When the browser refuses to save a change made on the bar, the bar shows what is really on, and no longer "Translating".
- The switches of the popup and its "order in options" link are easier to press with a finger: 24 px high instead of 20 and 16, at the same popup size.
- Japanese and Korean chat: `ﾅｲｽ` handed back as `ナイス` is no longer shown as a translation, an English line with `(づ￣ ³￣)づ` or `ヾ(´〇`)ノ` is no longer taken for Japanese, a name such as `yabai123` stays as typed inside a line of Japanese in Latin letters, and a Korean particle typed right after a link with a query goes back to the sentence.
- Firefox: closing the options with a number half typed saved it. 190 on the way to 19000 in the cache size deleted most of the cache. Only a higher number is kept then, and in Chrome too, where a number still being typed was lost.
- Firefox: every page, popup and chat opened left a "blocked eval" error in the console. The settings reader no longer tries it.
- Firefox, in Korean, on a very narrow options page: the title of the engine card was cut in two.
- The options page shows what another tab or device changed while it is open, and leaving a list you did not edit no longer writes its old content back.
- Two tabs that pause or resume at the same moment both keep their change. A list changed on another device is no longer overwritten when you come back to its field without typing. Pausing one more than 50 is refused with a message, where the oldest pause used to be lifted.
- A switch in the options or the popup stays on what is really saved when the browser refuses the change several times in a row.
- A MyMemory address typed with spaces around it is accepted, without the spaces.
- The popup no longer scrolls when a DeepL key is saved, and a "Not saved." message gets two lines.
- At 400% zoom the options page showed an engine's name as one letter, cut every language button to a letter or two, and scrolled sideways on the Activity and Advanced tabs.
- In Arabic, Hebrew and Persian, the lists in the options no longer show "!fish" as "fish!", and our notices and questions are written right to left.
- Arrow Down from "Auto" in the bar's language list goes to the first language, not the third, and Arrow Up from any language of the first row reaches "Auto".
- The list of the button under the message box closes when the bar's list opens, instead of staying open across it.
- A screen reader hears which interface language is chosen.
- The counter on the bar is easier to read: it was under the 4.5 to 1 contrast text holds.
- A name typed with two "@" in a list matches again, and "click again to confirm" no longer gives up early on a second use.
- When Google answers a whole group of lines with nothing while it still translates them one by one, the lines are asked alone and Google is no longer set aside for every language.
- A name in capitals beside Korean, Japanese, Chinese, Arabic or Thai words stays in capitals for the engine: "US 서버" is the US server again.
- A one-syllable word after an emoji is translated with its line in Korean, Japanese and Chinese: "진짜? 😂 네" lost its "yes".
- A foreign word quoted in a sentence no longer names the whole line: "how do you say 사랑해 in korean please" is English.
- A Japanese or Korean face such as "(*^^*)" no longer changes the language of the line it is in, and a face alone or a laugh with tears ("ㅋㅋㅠㅠ") is not sent to be translated.
- Korean typed in Latin letters is translated when it is a line of its own: "annyeonghaseyo", "gamsahamnida", "daebak". Google handed it back as typed.
- A Japanese word typed in Latin letters on a line of its own ("yabai", "omedetou", "daijoubu") is translated: "yabai" came back as "thank you" and the others as typed.
- A Japanese word glued to figures ("yabai123") is read as a name, not as a Japanese sentence.
- Our Japanese and Korean text says its language to the browser: Japanese keeps the Japanese shape of its characters and a screen reader its voice, and a Korean word is no longer cut in the middle at the end of a line.
- A browser set to Traditional Chinese with its script and region ("zh-Hant-TW") gets Traditional, not Simplified, and a language written another way in a settings file ("es-419", "pt-BR", "zh-CN") is kept instead of going back to automatic.
- An Arabic, Persian or Hebrew translation that starts with a Latin name ("Valorant ...", "GG ...") was drawn left to right, its punctuation on the wrong side. It now reads right to left when its words do.
- An everyday Russian word on its own, such as "да", "топ" or "ясно", was taken for Bulgarian or Ukrainian: a reader who only allows Russian lost the line.
- The Chinese chat initials "yyds" and "yysy" were read as Finnish because of their double y: a Finnish reader did not get the line translated.
- A Japanese, Korean or Chinese line that holds a name in Latin letters ending like a Portuguese word is read by its own script. It was sent as Portuguese and came back untranslated.
- The options page writes its dates and counts the way the interface language does: 11 December was "12/11" in every language.
- A single word is no longer given a wrong language: words shared by neighbouring languages ("vamos", "mano") could be named after a third one, then hidden or sent under the wrong name.
- Switching translation off no longer leaves "Translation failed" on a line that arrived at that very moment.
- The "Verbose console logs" box now decides whether debug messages are written to the console: they were written with it off as well.
- When the first read of the settings failed, the background worker ran on the factory settings until the next change. It now reads them again.
- More laughter is recognised and no longer sent to be translated: "sjsj", "dksjdksjd", "héhéhé", "xptdr", "muahaha", "jojojo". In Polish, "ale jaja" goes out whole instead of as "ale" ("but").
- Letters such as the Polish "ł" and the Turkish "ı" may be left unmarked like any accent: "wloski" and "fransizca" find their language in the lists, and "lodz" blocks "łodz".
- More laughter is left alone in Cyrillic ("пхахах", "хе-хе", "лол"), in Arabic and Persian ("ههههاي", "هخخخ") and in Chinese ("哈哈哈啊", "噗哈哈").
- A line whose translation took a second or so could be asked twice on a chat that was scrolling to its newest message.
- Turning "Pause when the tab is hidden" off while a tab was in the background did nothing for that tab until it was shown again.
- A list typed just before the options page closes is saved.
- A DeepL key typed fast keeps every character.
- A settings file whose accent colour is not offered here is imported, with the default colour.
- The options show only once the saved settings are read: a list typed before that replaced the real one. The MyMemory email and the Lingva address being typed when the page closes are saved.
- An address with a subdomain ("portfolio.github.io") stays whole. Only its end was taken for a link, and the translation could show another address.
- One dropped connection to Google no longer leaves a line without its translation: the request is made once more before Google is set aside.
- MyMemory past its daily allowance is left alone for five minutes at a time. It was read as a passing throttle and asked again every few seconds. A new contact email is tried at once.
- A line too long for MyMemory (500 bytes) no longer sets it aside for the lines that follow.
- A line is translated even when the question about its language never gets an answer: it waited for it without end.
- The popup no longer scrolls when an update is offered on a paused or blocked page, and long names wrap in the options at 200% zoom.
- In Tamil, the button of the popup's first card no longer sticks out of it.
- Traditional Chinese could be badged with your own language, and a line then left as already readable. A line written in Chinese characters is no longer taken for a language that does not use them.
- MyMemory past its allowance for the day is no longer asked once for every line of a group: the first refusal answers for the others.
- When every translation service was down, the lines refused meanwhile stayed without translation. Once a service answers, each one still on screen is asked again, one after the other.
- An Arabic, Persian or Hebrew translation that starts with a link was drawn left to right. It now reads right to left.
- After an update of the extension with the chat open, the bar could stay on screen with buttons that did nothing until the page was reloaded.
- A settings file is no longer refused whole for one value this version cannot read: that setting stays as it was. An old one no longer brings back the old default engine.
- A JSON file that is no settings file ("{"foo":1}") is refused with a message. It was accepted, and put every setting back to its default.
- When Google refused and the next service had nothing to say about a line (too long for it, or left blank), the bar went on saying "Translating" over a chat left as it was. The refusal is now what counts.
- Pausing translation while a translation was still being written into the message box did not stop it: the text could change after the pause.
- A file of another program that shares one setting name with ours ("targetLang", "enabled") was accepted as a settings file, and put every other setting back to its default. It is refused; the files exported by every published version still come in.
- On a full disk, the first start of the day stopped halfway, and old translations were no longer cleaned up.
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
- A Chinese visitor on a Japanese channel is translated as Chinese: "加油" came back in English as "Added oil" and "恭喜" as "Kyouki", and a Japanese reader got no translation of them at all. Now "come on" and "Congratulations".
- A number with its unit, such as "x2", "1.5x", "200k" or "1080p", stays as typed. It got a translation that said the same ("1,5x") and the badge of a language nobody wrote.
- Once a day, the clean-up of old translations held the chat's new lines for 1 to 3 seconds, longer on a large store. They no longer wait for it.
- Enter, or a click on the site's send button, while the translation was still being written into the box sent the line untranslated. Both are now held until the write answers, three seconds at most.
- A translation that took longer than that to reach the box was written there all the same, over whatever you had typed since. It is now dropped the moment you change the words, and after three seconds it is copied instead, with a notice.
- "that steak place ($$$)" lost its "($$$)", and "he called me a (***)" its censored word: one sign repeated between brackets was taken for a face. The bow "m(_ _)m" left its second "m" as a word when others followed.
- When Google went blank on a group of lines, then refused lines asked alone, it was asked again at once. It now rests, and the next service answers.
- After a change of interface language, the bar, its language lists and the mark of a deleted line still told a screen reader the old one, and two buttons of the bar kept their old names.
- Searching a language by its Korean name found nothing until each syllable was whole.
- Korean text of the site itself was broken at its spaces only, a rule meant for our own text.
- One damaged language in the stored settings put every setting back to its default.
- With the default budget, a long fast chat spent its requests a little faster than it came back, then lost lines. Under a quarter of the budget, lines are grouped a little more instead, and only as long as the budget asks for.
- While every translation service rested, each line it refused still used up the budget, and the lines after the rest were refused too.
- The interface in 42 languages was read line by line and about a thousand texts were corrected. Four of them said the opposite of the English in Hungarian, Vietnamese, Tamil and Bulgarian, among them "chat text is never encrypted". The last texts added spoke to the reader formally in catalogues written informally, and options such as "On-device" were used as if they were the subject of a sentence.
- After an outage, one line no service can translate stopped all the other lines waiting from being asked again. They now go on without it.
- With translation off everywhere, the tooltip of the power button said paused channels stay paused, while the one being watched is turned back on: it now says the other ones do.
- After a change of interface language, the preview of a message kept its old language for a screen reader and in its tooltips.
- The options page stayed empty when the settings could not be read at first: it now asks again until they come.
- A face drawn with one sign was sent as words when it had arms, "m(**)m" or "＼(**)／", and a bow right after a Japanese or Korean word left its second "m".
- "(★★★☆☆)", "($$/$$$)", "($$$+)" and "(+/-)" were taken for faces and left out of the translation.
- So were "($$ - $$$)", "($/€/£)" and "(★/★★★)". And "ありがとうo(^_^)o" left its first "o" as a word.
- Searching a language by its Korean name found nothing on the first consonant of a syllable.
- Two quick changes of interface language could leave the bar in the first one, marked as the second.
- A line refused because all channels together had reached the limit still used up one request of its own channel.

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
