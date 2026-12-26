# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The "…" that marks a line waiting for its translation appears after one second instead of a quarter of a second, so it no longer flashes on lines that are translated right away. In "translate on hover" mode it still comes at once, since you asked for that line.

### Fixed

- Messages kept after a moderator deletes them: a word you block afterwards hides them too, their translation is no longer lost when the service mistakes the line for English, and changing the reading or the interface language no longer leaves the old translation or the old "Deleted" label on them (the message stays, without a translation). Blocking a word of a line no longer hides the message kept under it, turning the option on also covers the lines already on screen, the newest line is kept when it is deleted, and a line YouTube draws again beside the old one is no longer shown as deleted.
- Pausing a live and resuming it no longer stops the lines already on screen from being kept when a moderator deletes them.
- An @mention of a handle with a dash, a dot, an accent or letters of another script (Japanese, Hindi, Persian and so on) is read whole: it no longer sends the end of the handle to be translated, and a reply you write keeps it intact. A full stop right after the handle stays outside it, and so do words written right after a Latin handle in Japanese, Chinese, Korean or Thai ("@viewer1ありがとう" translates "ありがとう").
- A message removed by a moderator loses its translation too. YouTube hides the words and keeps the line, so the
  translation stayed readable under the notice.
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

### Added

- Report a wrong translation from the chat: point at a translated line and press the flag. You see the exact text, say what is wrong and what it should say, then the extension copies it and opens the right Discord channel. It sends nothing itself, and mentions and links are taken out.
- Options, About: "Report a bug" copies a form with your version, browser and engine and opens Discord. "Correct the interface text" does the same for a badly translated button.
- After 200 translated lines on a page, the chat invites you once to report wrong translations. It never asks again.
- These texts are translated in all 43 languages.
- Options, Display: "Keep messages deleted by a moderator", off by default. On, a message a moderator deletes stays readable, marked "Deleted", with its words and its translation: in the line itself when YouTube marks it deleted, or with the author's name under the line before when YouTube takes it off the page. The oldest lines YouTube trims and a cleared chat keep nothing. Turning the option or the translation off removes every kept line.
- Live chat translation for YouTube live streams and their chat replay (`www.youtube.com/live_chat`, in the watch page and
  in the pop-out chat), built from Douyin Chat Translator 1.0.0 (`c155dda`).
