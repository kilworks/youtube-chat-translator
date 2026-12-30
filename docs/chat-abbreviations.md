# Chat spelling said in full: the words, their pages, and the words left out

`src/content/chatSlang.ts` (the `ABBREVIATED` table, and `tqt` in `WORDS`) writes these in full before a line goes to the engine, only when the
line is surely in that language. The message on screen never changes. A word is here only with two pages that give it and one reading in a chat.
Pages read on 2026-12-26 with an automatic reading tool, not by eye; `trkl`, `stv`, `amk`, `waggie` and the Turkish -yo pages were read the day before.

The measurement: 547 test lines, two blind judges, 269 better and 50 worse, for the five languages as a whole, on a table that also held some of
the words left out below. It says nothing of each word alone. Finnish was measured too, gained nothing, and is not here.

Some are left as typed where the words around them say something else, or may: "mtn dew", "mon forfait mtn", "un nouveau vrm" (an avatar), "ipv 6" with no number before it,
"noapte bn" ("bună"), and `mn` in Romanian except after "la", "cu" and the like, as it may be "mâine" (tomorrow). The rules are in `NOT_THERE`. In a line all in
capitals, a dozen that are also names (`mtn`, `bcp`, `krl`) stay too.

`vgm` is "volgens mij" and video game music: it is written in full only where the first fits, opening or ending what is said or beside the verb, and not
after an article, a preposition or an adjective ("naar vgm", "prachtige vgm"). `en sah` after "to be" is "sérieux" ("elle est en sah").

## English

`src/content/abbreviations.ts` spells these out before the line goes to the engine, for a reader in another language. The message on screen never
changes. Each has a page of the English Wiktionary that gives this sense (read 2026-12-28; the link is on the word), and Google left it as typed or
read it as something else, alone or in a sentence. Alone, `wdym` came back as "fumée" (read as Polish), `idgaf` as "je vais" (Welsh), `hru` as "le jeu"
(Czech), `kys` as "baiser" (Danish).

**Anywhere**: no language of the extension writes these letters for anything else. Spelled out in a line that reads as English, and in a line made only of
chat abbreviations and words like "bro" or "lol", on any channel.

[idgaf](https://en.wiktionary.org/wiki/idgaf) I don't give a fuck, [idfk](https://en.wiktionary.org/wiki/idfk) I don't fucking know, [idrc](https://en.wiktionary.org/wiki/idrc) I don't really care, [idts](https://en.wiktionary.org/wiki/idts) I don't think so, [idgi](https://en.wiktionary.org/wiki/idgi) I don't get it, [iykyk](https://en.wiktionary.org/wiki/iykyk) if you know, you know, [ykwim](https://en.wiktionary.org/wiki/ykwim) you know what I mean, [wbu](https://en.wiktionary.org/wiki/wbu) what about you, [wya](https://en.wiktionary.org/wiki/wya) where are you, [wth](https://en.wiktionary.org/wiki/wth) what the hell, [wdyt](https://en.wiktionary.org/wiki/WDYT) what do you think, [stfu](https://en.wiktionary.org/wiki/stfu) shut the fuck up, [sybau](https://en.wiktionary.org/wiki/sybau) shut the fuck up, [gtfo](https://en.wiktionary.org/wiki/gtfo) get the fuck out, [gtfoh](https://en.wiktionary.org/wiki/GTFOH) get the fuck out of here, [ikyfl](https://en.wiktionary.org/wiki/ikyfl) you're fucking lying, [smfh](https://en.wiktionary.org/wiki/SMFH) what a shame, [ihy](https://en.wiktionary.org/wiki/ihy) I hate you, [ilysm](https://en.wiktionary.org/wiki/ilysm) I love you so much, [tysm](https://en.wiktionary.org/wiki/tysm) thank you so much, [tyvm](https://en.wiktionary.org/wiki/tyvm) thank you very much, [nty](https://en.wiktionary.org/wiki/nty) no thank you, [yw](https://en.wiktionary.org/wiki/yw) you're welcome, [brb](https://en.wiktionary.org/wiki/brb) be right back, [gtg](https://en.wiktionary.org/wiki/gtg) gotta go, [ttyl](https://en.wiktionary.org/wiki/ttyl) talk to you later, [omw](https://en.wiktionary.org/wiki/omw) on my way, [hmu](https://en.wiktionary.org/wiki/hmu) contact me, [icymi](https://en.wiktionary.org/wiki/icymi) in case you missed it. So are the older `hbu` `idc` `idek` `iirc` `ikr` `istg` `lmk` `nvm` `ofc` `smh` `tbh` `wdym` `wyd`.

**English only**: spelled out in a line that reads as English, or alone on a channel in English. Elsewhere the line leaves as typed.

[idec](https://en.wiktionary.org/wiki/idec) I don't even care, [wym](https://en.wiktionary.org/wiki/wym) what do you mean, [wtv](https://en.wiktionary.org/wiki/wtv) whatever, [wsp](https://en.wiktionary.org/wiki/wsp) what's up, [wsg](https://en.wiktionary.org/wiki/wsg) what's up, [hru](https://en.wiktionary.org/wiki/hru) how are you, [ffs](https://en.wiktionary.org/wiki/ffs) for fuck's sake, [fml](https://en.wiktionary.org/wiki/fml) my life is fucked, [jfc](https://en.wiktionary.org/wiki/jfc) fucking hell, [mfs](https://en.wiktionary.org/wiki/mfs) people, [kys](https://en.wiktionary.org/wiki/kys) kill yourself, [ily](https://en.wiktionary.org/wiki/ily) I love you, [oml](https://en.wiktionary.org/wiki/oml) oh my god, [ty](https://en.wiktionary.org/wiki/ty) thank you, [np](https://en.wiktionary.org/wiki/np) no problem, [nbd](https://en.wiktionary.org/wiki/nbd) no big deal, [gn](https://en.wiktionary.org/wiki/gn) good night, [tmi](https://en.wiktionary.org/wiki/TMI) too much information, [ftw](https://en.wiktionary.org/wiki/ftw) for the win, [nvr](https://en.wiktionary.org/wiki/nvr) never, [tmr](https://en.wiktionary.org/wiki/tmr) tomorrow, [tmrw](https://en.wiktionary.org/wiki/tmrw) tomorrow, [lwk](https://en.wiktionary.org/wiki/lwk) (low-key).

### From what the chat writes

The second pass (2026-12-28) starts from 382,648 different lines of English channels: the short forms no dictionary holds, by frequency, crossed with the 57,346
titles of the English Wiktionary's categories for abbreviations, internet slang, texting and video games. A form is added when Google gets it wrong today and right after.

Measured on 220 rewritten lines drawn at random, before and after, on Google in French, Spanish and German (637 pairs that differ), read blind by two models that had
to find the whole line right: both did for 89 before and 426 after. They preferred the line as it was in 37 and 31 pairs. Three kinds of line that lost were then corrected
("go to b4", "sus someone", "WW subs"), and the sample was not read again.

[tdy](https://en.wiktionary.org/wiki/tdy) today, [tn](https://en.wiktionary.org/wiki/tn) tonight, [g2g](https://en.wiktionary.org/wiki/G2G) gotta go, [l8r](https://en.wiktionary.org/wiki/l8r) later, [gr8](https://en.wiktionary.org/wiki/gr8) great, [w8](https://en.wiktionary.org/wiki/w8) wait, [any1](https://en.wiktionary.org/wiki/any1) anyone, [some1](https://en.wiktionary.org/wiki/some1) someone, [every1](https://en.wiktionary.org/wiki/every1) everyone, [cya](https://en.wiktionary.org/wiki/cya) see you, [otw](https://en.wiktionary.org/wiki/OTW) on the way, [atm](https://en.wiktionary.org/wiki/ATM) right now, [omds](https://en.wiktionary.org/wiki/omds) oh my god, [yk](https://en.wiktionary.org/wiki/yk) you know, [fym](https://en.wiktionary.org/wiki/fym) what the fuck do you mean, [wtaf](https://en.wiktionary.org/wiki/wtaf) what the actual fuck, [smd](https://en.wiktionary.org/wiki/smd) suck my dick, [tfw](https://en.wiktionary.org/wiki/tfw) that feeling when, [gj](https://en.wiktionary.org/wiki/gj) good job, [gz](https://en.wiktionary.org/wiki/gz) congratulations, [gratz](https://en.wiktionary.org/wiki/gratz) congratulations, [ull](https://en.wiktionary.org/wiki/ull) you'll, [bcs](https://en.wiktionary.org/wiki/bcs) because, [bouta](https://en.wiktionary.org/wiki/bouta) about to, [typa](https://en.wiktionary.org/wiki/typa) type of, [allat](https://en.wiktionary.org/wiki/allat) all that, [gaf](https://en.wiktionary.org/wiki/gaf) give a fuck, [smt](https://en.wiktionary.org/wiki/smt) something, [sumn](https://en.wiktionary.org/wiki/sumn) something, [gud](https://en.wiktionary.org/wiki/gud) good, [rly](https://en.wiktionary.org/wiki/rly) really, [rlly](https://en.wiktionary.org/wiki/rlly) really, [defo](https://en.wiktionary.org/wiki/defo) definitely, [deffo](https://en.wiktionary.org/wiki/deffo) definitely, [probs](https://en.wiktionary.org/wiki/probs) probably, [deadass](https://en.wiktionary.org/wiki/deadass) seriously, [sus](https://en.wiktionary.org/wiki/sus) suspicious, [ded](https://en.wiktionary.org/wiki/ded) dead, [crine](https://en.wiktionary.org/wiki/crine) crying, [bs](https://en.wiktionary.org/wiki/bs) bullshit, [fk](https://en.wiktionary.org/wiki/fk) fuck, [fuk](https://en.wiktionary.org/wiki/fuk) fuck, [fkn](https://en.wiktionary.org/wiki/fkn) fucking, [pmo](https://en.wiktionary.org/wiki/pmo) pisses me off, [dih](https://en.wiktionary.org/wiki/dih) dick, [shi](https://en.wiktionary.org/wiki/shi) shit, [cuh](https://en.wiktionary.org/wiki/cuh) bro, [bruv](https://en.wiktionary.org/wiki/bruv) bro, [blud](https://en.wiktionary.org/wiki/blud) bro, [gng](https://en.wiktionary.org/wiki/gng) bro, [vro](https://en.wiktionary.org/wiki/vro) bro, [unc](https://en.wiktionary.org/wiki/unc) old man, [vc](https://en.wiktionary.org/wiki/VC) voice chat, [afk](https://en.wiktionary.org/wiki/AFK) (kept, in capitals). `fkin`, `mfer` and `shii` are spellings of words above and have no page of their own. The last letter may be held down (`idgaff`, `frrr`).

**In a sentence only** (`src/content/englishInContext.ts`), where the words beside them settle the sense: [ure](https://en.wiktionary.org/wiki/ure) (you're, or your), [alr](https://en.wiktionary.org/wiki/alr), [mb](https://en.wiktionary.org/wiki/mb), [rq](https://en.wiktionary.org/wiki/rq), [gm](https://en.wiktionary.org/wiki/gm), [sup](https://en.wiktionary.org/wiki/sup), [lfg](https://en.wiktionary.org/wiki/LFG), [b4](https://en.wiktionary.org/wiki/b4), [ion](https://en.wiktionary.org/wiki/ion) (I don't),
[fam](https://en.wiktionary.org/wiki/fam), [stg](https://en.wiktionary.org/wiki/stg), [tf](https://en.wiktionary.org/wiki/tf), [cu](https://en.wiktionary.org/wiki/CU), [acc](https://en.wiktionary.org/wiki/acc), [cba](https://en.wiktionary.org/wiki/cba), [fw](https://en.wiktionary.org/wiki/fw), [ts](https://en.wiktionary.org/wiki/ts), [tuff](https://en.wiktionary.org/wiki/tuff), [type shi](https://en.wiktionary.org/wiki/type_shi), [ahh](https://en.wiktionary.org/wiki/ahh), [wb](https://en.wiktionary.org/wiki/wb), [nt](https://www.urbandictionary.com/define.php?term=nt) (nice try), `no1` (no one).

**The words of a live stream**: "tysm for the sub" came back in French as "merci beaucoup pour le sous". `sub`, `subs`, `gifted`, `sub goal`, `subbed`, `prime sub`, `follow`, `raid`, `clip that`, `mod him`, `ban him`,
`timeout`, `lurking` and `drops` are written so that a channel's subscription, raid or moderator is understood. Subtitles ("sub or dub", "eng sub"), a player ("sub him in"), the sandwich and "sub 50" stay as typed.

**Slang in full words**, only where the line shows the chat sense: "I bet 5 bucks", "a baseball cap", "the peak of the mountain" and "he dipped his fries" go as typed.
[bet](https://en.wiktionary.org/wiki/bet), [say less](https://en.wiktionary.org/wiki/say_less), [based](https://en.wiktionary.org/wiki/based), [facts](https://en.wiktionary.org/wiki/facts), [no shot](https://en.wiktionary.org/wiki/no_shot), [on God](https://en.wiktionary.org/wiki/on_God), [wild](https://en.wiktionary.org/wiki/wild), [take the L](https://en.wiktionary.org/wiki/take_the_L), [ass](https://en.wiktionary.org/wiki/ass), [dogwater](https://en.wiktionary.org/wiki/dogwater), [bussin'](https://en.wiktionary.org/wiki/bussin'), [drip](https://en.wiktionary.org/wiki/drip), [swag](https://en.wiktionary.org/wiki/swag), [rizz up](https://en.wiktionary.org/wiki/rizz_up), [peak](https://en.wiktionary.org/wiki/peak), [go hard](https://en.wiktionary.org/wiki/go_hard), [yap](https://en.wiktionary.org/wiki/yap), [crash out](https://en.wiktionary.org/wiki/crash_out), [aura farming](https://en.wiktionary.org/wiki/aura_farming), [ragebait](https://en.wiktionary.org/wiki/ragebait), [cope](https://en.wiktionary.org/wiki/cope), [malding](https://en.wiktionary.org/wiki/malding), [tweak](https://en.wiktionary.org/wiki/tweak), [backseat](https://en.wiktionary.org/wiki/backseat), [flex](https://en.wiktionary.org/wiki/flex), [mog](https://en.wiktionary.org/wiki/mog), [goon](https://en.wiktionary.org/wiki/goon), [jork](https://en.wiktionary.org/wiki/jork), [int](https://en.wiktionary.org/wiki/int), [throw](https://en.wiktionary.org/wiki/throw), [grief](https://en.wiktionary.org/wiki/grief), [dub](https://en.wiktionary.org/wiki/dub), [parlay](https://en.wiktionary.org/wiki/parlay), [dip](https://en.wiktionary.org/wiki/dip).
`my g`, `run it back`, `run it down mid` and `smurf` have no page there with that sense: they were read in the chat itself.

**Checked on ordinary English**: the 2,044,152 English sentences of [Tatoeba](https://tatoeba.org) (CC BY 2.0, read outside the repository) go through the same code. 599 changed with the second pass as first written, 491 of them already before it (416 for `goat`, the animal); 74 do now, each read and each in the chat sense ("Quit yapping!", "He looks sus.").

**Every rule on real chat** (2026-12-30): the 451 English rules went over 2,192,110 different English lines of [twitch_chat](https://huggingface.co/datasets/lparkourer10/twitch_chat) (CC BY-SA 4.0) and
2,020,878 of Tatoeba, both read outside the repository. 78,439 chat lines were rewritten, and 106 of Tatoeba. Up to 40 rewritten lines per rule were read, 9,978 in all, by one reader model, with known mistakes hidden among them (30 of 30 found):
263 said something else, 208 were only clumsy. What went wrong most, and what changed: `W` in capitals inside a sentence is a champion's key more often than a win, so a verdict has to be due there too; `ure` is "you're" unless
a preposition or the like stands before it; `rq` is a thing after "a good" or "can i"; `bussin` is not only said of food; "threw the game" is seldom on purpose; and the rule that made "X is amazing" of "X goated" is gone, since the word before is not always a name.
Of the 263, 76 still come out the same: "crashing out" for falling asleep, `mogs` the creatures, `TMI` the chat interface, `np` a game server, a word split by an emote. Each was seen once or twice, and nothing beside the word tells them apart.

### Third pass: what the judges still refused

The lines the second pass left wrong were sorted by cause (2026-12-29), and the largest causes that a rule can settle were corrected:

- `af`, `asf` and "as fuck" after an adjective: "so damn hard" keeps the force, where "hard as fuck" came back in French as "dur comme de la merde".
- [goat](https://en.wiktionary.org/wiki/GOAT) is "legend" in "my goat" said to someone and in "what a goat", where "the greatest of all time" broke the sentence. Everywhere, "legend" lost to it in front of the judges (37 lines right for 51). The animal and an emote code (`:goat:`) stay.
- [lock in](https://en.wiktionary.org/wiki/lock_in) at the end of what is said is "focus", and "he is so locked in" or "chat is locked in" is focused: Google wrote "enfermé". "He is locked in" alone stays: the ordinary sentences of Tatoeba say it of a door. So does picking a champion ("lock in" and a name).
- [sus](https://en.wiktionary.org/wiki/sus) said of someone is "shady": "suspicious" came back as "méfiant", which is said of the one who suspects. Of a thing it stays "suspicious".
- [ik](https://en.wiktionary.org/wiki/ik) I know, [js](https://en.wiktionary.org/wiki/js) just, `y r u` why are you, `how in tf` how the fuck, in a sentence only.
- [ight](https://en.wiktionary.org/wiki/ight) alright, [srsly](https://en.wiktionary.org/wiki/srsly) seriously: twenty words that MultiLexNorm puts in full were tried on real chat lines. `finna` and `boutta` did better too, but word for word they give "I going to go": they wait for the variant that adds the verb (`phonetic-english`, docs/translation-variants.md). `tryna`, `gunna`, `ima`, `hella`, `bruh`, `convo` and `n` did not.
- `ig` beside "link", "story" or a colon is Instagram.

Measured on 130 lines never judged before (390 translations by Google into French, Spanish and German), read blind by two models that had to find the whole line right:
both did for 127 before and 263 after, and 9 were lost. On another 90 lines about `w`, `l` and `ig`: 8 of 268 before, 152 after. What the judges and a code review found
in those samples was then corrected, and the words above were added; the samples were not read again.

### Fourth pass: what a third of the lines still got wrong

600 rewritten lines drawn at random, none judged before, were read by the same two blind judges (2026-12-29). After a first round of corrections, the 696 translations still wrong, on 333 lines, were sorted by a model into
one main cause each: slang beside the word we rewrite, left as typed (217), our own rewrite (153), a typing mistake (138), a name or an emote read as a word (84), a line nobody can read
without the stream (66), Google on good plain English (38). Each wording below was tried on about 15 real lines, against the one before it, before it was kept.

- **A comma.** "bro cannot calculate, what a shame", "you good, bro": what ends or opens a line was read with what stood beside it ("Bruder kann nicht mit Enttäuschungen rechnen"). The same at the start ("smh bring back") and in passing ("fade tbh u can land it"). Moving "honestly" or "for real" to the front did worse.
- **Another wording**: `ngl` `icl` `tbh` honestly, `smh` what a shame, `crash out` a tantrum ("meltdown" came back as a nuclear one), `lock in` stay focused, `goat` best of all time ("greatest" came back as a size), `tuff` awesome, `mfs` people, `my goat` my idol.
- **L beside a name or a thing**, as W already was: "L mods" is "terrible mods", "L Tays" is "Tays is terrible". A small `l` that opens a line is as often "I": it goes as typed. `W` counts inside a sentence too, after "that's", "such a" or "yeah".
- **Words of the chat never handled**: `yo` that opens a line is "hey" ("yo mama" stays), "chat" called at the end is "everyone" after a greeting or an exclamation only ("read the chat" stays), `dis`, `gon`, `bout to`, `tf you mean`, `nigga` and `nga` dude (`nga` only after an English word: Tagalog says it in every other sentence), "long ass stream" is a long stream, "Leon type shit" is "or something like that", "holy peak", "100k subs" are subscribers.
- **Tried and left out**, no better or worse: `bs`, `shi`, `mf`, `unc`, `rn`, `atp`, `goated`, `prob`, `tho`, `ez`, `yall`, `wtf` before a verb, `fr` inside a sentence, a comma before `lol`.

Measured on lines drawn afresh once the rules were settled, Google in French, Spanish and German, a translation counting only when both judges found the whole line right:

| Lines | Translations | Right before | Right after | Lost |
| --- | --- | --- | --- | --- |
| Already rewritten before this pass (300) | 900 | 500 | 555 | 5 |
| Rewritten by this pass only (100) | 300 | 82 | 172 | 11 |

Here every line counts, also those this pass does not touch; the 426 of 637 above counted only the pairs that differed, so the two shares do not compare. What the check on other languages found
afterwards was corrected (`nga`, `dis that`, `tuff` the stone) and the lines were not read again.

What is left is mostly beyond a list of words. The 136 failed lines of the first half that a model could say in plain English, whole sentence by whole sentence, went from 111 to 343 right translations
of 408: the reader has to understand the line, and each of these lines fails on a word of its own.

On ordinary English, 117 of the 2,044,152 sentences of Tatoeba change, 110 before: the new ones hold "some weird ass coincidence" and "my nigga". On 409,652 lines of channels in
other languages, 58 more change, and all 58 are written in English.

### Fifth pass: every rule on two million chat lines

9,978 rewritten lines, up to 40 per rule, were read by a model (2026-12-30): 263 said something else. A first round of corrections left 76 of them, this one leaves 29, and 4 of those 29 are right (the reading noted the wrong number).
Of the 9,506 lines read without a complaint, 6 change, none for the worse. Over 5.4 million lines and sentences, 159 change.

- **W is a key** when the line names another one, a passive or a cast ("drop W to reset Q"), or says what it does ("W gives lifesteal").
- **An emote that stands for an O**: "W OMEGALUL W", "L OMEGALUL SER" go as typed.
- **"Smurfing" a game, or hard**, is dominating. Alone it stays "playing on a low-rank account".
- **A thing, not a clause**: "on np" (a server), "tmi list" (the chat interface of Twitch), "need nvr" (a recorder), "smt reference" (a game).

Left, because nothing beside the word settles it: "that tuff" (tough or awesome), "I have 3 subs" (paid by or to), "alr cant" (already or alright), "smurfing" that ends the line, "backseating" as a pun, "lets do recursive rq", "check X ig" (Instagram or I guess), an emote after W ("W Chatting").

### What exists already

Read on 2026-12-28 and 2026-12-29, complete projects first. None is copied here.

| Project | Licence | Why it is not used |
| --- | --- | --- |
| [ekphrasis](https://github.com/cbaziotis/ekphrasis) (Python, 2025) | MIT | The nearest whole project. Its slang is a list of 5,441 entries replaced word by word. On 120 lines drawn at random among those it or this table changes (269 pairs), both judges found 81 right with it and 174 with this table: "sus" becomes "see you soon", "up" becomes "what is up" |
| [TwitchChatTranslator](https://github.com/Alban1911/TwitchChatTranslator) (JavaScript, 2026) | MIT | Translates chat, with nothing for slang |
| [WoW-Translator](https://github.com/Pirson-s-Addons/WoW-Translator) (Lua, 2026) | MIT | 173 words of one game |
| [byt5-small-multilexnorm2021-en](https://huggingface.co/ufal/byt5-small-multilexnorm2021-en) (model, 2023) | Apache-2.0 | 1.2 GB: too heavy for a browser. Not measured |
| [genz-slang-t5-small](https://huggingface.co/universalgamingfen1/genz-slang-t5-small) (model) | Apache-2.0 | 242 MB, trained on data its page does not name. Not measured |
| [MoNoise](https://bitbucket.org/robvanderg/monoise) (C++) | GPL-3.0 | The licence does not fit an MIT extension, and it needs 4 to 8 GB of memory |
| [internet-slang](https://www.npmjs.com/package/internet-slang) (npm, 2020) | ISC | A list of 2,864 entries, without the sense a sentence gives |

Corpora were used to measure and to find gaps, never copied: [MultiLexNorm](https://bitbucket.org/robvanderg/multilexnorm) (4,917 English messages put in full by hand), a public set of Twitch lines (CC BY-SA) and
Wiktionary as extracted by [kaikki.org](https://kaikki.org) (CC BY-SA). MultiLexNorm is what showed the `w` that means "with".

What the same letters are elsewhere:

| Word | Elsewhere |
| --- | --- |
| `ty` | "you" in [Czech, Polish and Slovak](https://en.wiktionary.org/wiki/ty), and a first name in English ("Ty won") |
| `np` | [np.](https://en.wiktionary.org/wiki/np.), "for example" in Polish |
| `w` | the key of a champion ("max w first"), and "with" ("w my mom"), which is written so; a small `w` is a win only where a verdict is due ("got the w") |
| `VC`, `ATM` | in capitals, Vice City and the cash machine: they go as typed, unless the whole line is in capitals or, for `VC`, the line holds a sure sign of the voice chat ("join VC", "listen in VC", a mic, a teammate, League) |
| `smd` | a part soldered on a circuit board ("my SMD order", "smd is hard to solder"): the insult is told to someone and ends there |
| `hru` | "game" in [Czech](https://en.wiktionary.org/wiki/hru) and Slovak ("za hru") |
| `kys` | "kiss" in [Danish](https://en.wiktionary.org/wiki/kys) |
| `ong` | "bee" in [Vietnamese](https://en.wiktionary.org/wiki/ong), an NGO in French, Spanish and Portuguese |
| `gn` | the national guard in [Spanish](https://en.wiktionary.org/wiki/GN), natural gas in French |
| `wsp` | [WhatsApp](https://textslangmeaning.com/wsp-meaning/) in Spanish ("pasame tu wsp") |
| `tmr` | an insult in [Peruvian Spanish](https://en.wiktionary.org/wiki/tmr) |
| `ffs` | the Swiss railways in [Italian](https://en.wiktionary.org/wiki/FFS) |
| `fml` | "família" in [Portuguese](https://en.wiktionary.org/wiki/fml) |
| `ily` | "such" in old [Hungarian](https://en.wiktionary.org/wiki/ily) |
| `jk` | a schoolgirl in [Japanese](https://en.wiktionary.org/wiki/JK) |
| `imo` | "potato" in [Japanese](https://en.wiktionary.org/wiki/imo) typed in Latin letters |
| `rn` | a Brazilian state in [Portuguese](https://en.wiktionary.org/wiki/RN), a road in French |
| `fs` | the state railways in [Italian](https://en.wiktionary.org/wiki/FS) |

Measured on 435,319 real chat lines in 38 languages: 163 lines change, and every one of the 100 on channels in another language is written in English or is only
abbreviations. `ty` first changed nine Czech, Polish and Slovak lines that read as English ("ty nikdy nejsi right"); it is now thanks only at the end of what is said, or
before someone or "for".

Left as typed:

| Word | Why |
| --- | --- |
| `lfg` beside a game or a rank | "looking for group" |
| `mb` after a number, `kms` after a number or alone | Megabytes, kilometres; `kms` is also "kill myself", and a wrong guess there is worse than none |
| `rq` in "he rq again" | "ragequit" as a verb: "real quick" only ends what is said |
| `g2g` elsewhere than at the start of what is said | A shop for game accounts, and "good to go" |
| `sum`, `ntm`, `wit`, `gc`, `wr`, `pb`, `pos`, `ign` | Several senses in English |
| `og` `op` `dm` `diff` `gg` `wp` | Understood, or words of games the reader knows; `og` is "and" in Danish and Norwegian |
| `naw` `m8` `sth` `prob` `grats` `innit` `ye` | Google is no better with them in full |
| `caught in 4k`, `ff`, `rizz`, `ragebaiting` alone, `huzz`, `type beat` | Two readings in three were no better, or worse, than Google alone |
| `he sold`, `he choked`, `is cooking`, `cracked`, `feeding`, `ratio`, `sleeper`, `aura`, `down bad`, `skill issue` | An ordinary sense as often as the slang, or already understood |
| `sold my game`, `smoked`, `roasted`, `racks`, `bands`, `bottled it`, `tapped in`, `salty`, `fair play`, `piss off`, `mental`, `crazy work`, `clutched`, `whiffed`, a "30 second timeout" | Nothing in the sentence tells the slang from the ordinary sense: they were in the second pass, and a reading on ordinary English took them out |
| `on god` ending a sentence, `he timed out` | "He relies totally on God", and a connection that drops |
| `goat` in small letters, unless someone is called one | The animal |
| `smd`, `atm`, unless the words around them settle it | The soldered part, the cash machine |
| `fwiw` `fafo` | Google is no better with them in full |
| `idk` `omfg` `imho` `afaik` `asap` `smth` `abt` `obv` `prolly` `tryna` `imma` `lemme` | Google already gets them |
| `istfg` `idfwu` `wydm` `hifw` `idkwym` | No page found |
| `gg` `wp` `ez` `pog` `kekw` and the like | Emotes and game words stay as they are (`src/shared/glossary.ts`) |

## Spanish, Portuguese, German, Russian, Polish and Turkish, from what the chat writes

The second pass outside English (2026-12-28). It starts from 460,194 different Twitch lines of channels in these languages: the short forms no dictionary holds,
and those the English Wiktionary marks as abbreviation, slang or internet, by frequency. A word is added when Google gets it wrong today and right after, and a page gives its sense.
Links go to the Wiktionary in English unless said. A few are spellings of the word beside them and have no page of their own (`vrga`, `esque`, `mlks`, `diggah`, `tkm`).

Measured on lines drawn at random among those that change, before and after, on Google in English and French, read blind by two models that had to find the whole line right.
None of these lines had been translated or judged while choosing the words. `amq` and `net`, which lost, were taken out after the reading with their 111 lines, two exceptions were added ("eig." inside a sentence, "проходит ток"), and the sample was not read again.

| Language | Lines read | Both right, before | Both right, after | Both prefer after | Both prefer before | Chat lines that change |
| --- | --- | --- | --- | --- | --- | --- |
| Spanish | 100 | 13 | 47 | 51 | 0 | 2,759 of 125,091 |
| Portuguese | 98 | 13 | 46 | 45 | 1 | 328 of 25,044 |
| German | 83 | 21 | 37 | 23 | 3 | 727 of 109,877 |
| Russian | 100 | 23 | 58 | 52 | 3 | 4,562 of 186,108 |
| Polish | 25 | 2 | 17 | 19 | 0 | 113 of 14,074 |
| Turkish | 6 | 1 | 3 | 3 | 0 | too few to tell |

**Turkish**: only 2,414 different chat lines were found, so the words come from 53,131 public tweets, and Google already reads most of them. Four words and a few whole lines are added, no more.
**Arabic**: nothing is added. 389 different chat lines were found, nearly all from one channel, and tweets are not chat. Google does miss some of what the tweets hold
(`فشخ` "very", `تكفى` "please", `مزز`), which is where to start when there is Arabic chat to measure on.

**Spanish**: [we](https://en.wiktionary.org/wiki/we) and wey, dude, [kbron](https://en.wiktionary.org/wiki/kbron) cabrón, [mrd](https://en.wiktionary.org/wiki/mrd) mierda, [mrda](https://en.wiktionary.org/wiki/mrda) mierda, [vrg](https://en.wiktionary.org/wiki/vrg) verga, [alv](https://en.wiktionary.org/wiki/alv) a la verga, [hdp](https://en.wiktionary.org/wiki/hdp) hijo de puta, [ptm](https://en.wiktionary.org/wiki/ptm) a curse, [ctm](https://en.wiktionary.org/wiki/ctm) a curse, or a son of a bitch after "ese", [csm](https://en.wiktionary.org/wiki/csm) the same, [pta](https://en.wiktionary.org/wiki/pta) puta, [pto](https://en.wiktionary.org/wiki/pto) puto, [neta](https://en.wiktionary.org/wiki/neta) "la neta", the truth, [vdd](https://en.wiktionary.org/wiki/vdd) verdad, [nd](https://en.wiktionary.org/wiki/nd) nada, [ns](https://en.wiktionary.org/wiki/ns) no sé, [esq](https://en.wiktionary.org/wiki/esq) es que, [qn](https://en.wiktionary.org/wiki/qn) quien, [ps](https://en.wiktionary.org/wiki/ps) pues, [tkm](https://en.wiktionary.org/wiki/tkm) te quiero mucho, [bn](https://en.wiktionary.org/wiki/bn) bien, [manco](https://en.wiktionary.org/wiki/manco) a bad player,
[nms](https://www.urbandictionary.com/define.php?term=nms) no mames, [dsp](https://migaku.com/blog/spanish/spanish-internet-slang) después, `ke` que ([MultiLexNorm](https://huggingface.co/datasets/robvanderg/MultiLexNorm)). `we` leaves as "bro": "güey" came back as "cool" or "crazy" 7 times in 32 (16 lines, in two languages).
Alone on a line: [nel](https://en.wiktionary.org/wiki/nel) no, [chale](https://en.wiktionary.org/wiki/chale) what a pity, [fome](https://en.wiktionary.org/wiki/fome) boring, `a huevo` ([huevo](https://en.wiktionary.org/wiki/huevo)) of course.

**Portuguese**: [crl](https://en.wiktionary.org/wiki/crl) caralho, [mlk](https://en.wiktionary.org/wiki/mlk) moleque, [nd](https://en.wiktionary.org/wiki/nd) nada, [msm](https://en.wiktionary.org/wiki/msm) mesmo, [gnt](https://en.wiktionary.org/wiki/gnt) gente, [cmg](https://en.wiktionary.org/wiki/cmg) comigo, [dms](https://en.wiktionary.org/wiki/dms) demais, [mds](https://en.wiktionary.org/wiki/mds) meu Deus, [vsf](https://en.wiktionary.org/wiki/vsf) vai se foder, [tnc](https://en.wiktionary.org/wiki/tnc) tomar no cu, [pprt](https://en.wiktionary.org/wiki/pprt) papo reto, seriously, [sla](https://en.wiktionary.org/wiki/sla) sei lá, [sdds](https://en.wiktionary.org/wiki/sdds) saudades, [ctz](https://en.wiktionary.org/wiki/ctz) certeza, [véi](https://en.wiktionary.org/wiki/v%C3%A9i) mano, [kd](https://en.wiktionary.org/wiki/kd) cadê, [resenha](https://en.wiktionary.org/wiki/resenha) fun, [tropa](https://en.wiktionary.org/wiki/tropa) the chat, when it is spoken to, [paia](https://en.wiktionary.org/wiki/paia) bad,
[sepa](https://www.dicionarioinformal.com.br/sep%C3%A1/) talvez, [tlg](https://www.dicionarioinformal.com.br/tlg/) tá ligado, [jgr](https://www.dicionarioinformal.com.br/jgr/) jogar, [brabo](https://en.wiktionary.org/wiki/bravo#Portuguese) great. Alone: [salve](https://en.wiktionary.org/wiki/salve) hello.

**German**: [eig](https://en.wiktionary.org/wiki/eig) eigentlich, [jz](https://en.wiktionary.org/wiki/jz) jetzt, [nd](https://en.wiktionary.org/wiki/nd) nicht, [ned](https://en.wiktionary.org/wiki/ned) nicht, [ka](https://en.wiktionary.org/wiki/ka) keine Ahnung, [wsl](https://en.wiktionary.org/wiki/wsl) wahrscheinlich, [zsm](https://en.wiktionary.org/wiki/zsm) zusammen, [iwo](https://en.wiktionary.org/wiki/iwo) irgendwo, [iwas](https://en.wiktionary.org/wiki/iwas) irgendwas, [iwer](https://en.wiktionary.org/wiki/iwer) irgendwer, [iwann](https://en.wiktionary.org/wiki/iwann) irgendwann, [mmn](https://en.wiktionary.org/wiki/mmn) meiner Meinung nach, [kb](https://en.wiktionary.org/wiki/kb) kein Bock, [gn8](https://en.wiktionary.org/wiki/gn8) gute Nacht, [digga](https://en.wiktionary.org/wiki/digga) and digger, bro, [bre](https://en.wiktionary.org/wiki/bre) bro, [safe](https://en.wiktionary.org/wiki/safe) for sure,
[kp](https://de.wiktionary.org/wiki/kp) keine Ahnung, [gz](https://de.wiktionary.org/wiki/gz) Glückwunsch, [eigtl](https://de.wiktionary.org/wiki/eigtl.) eigentlich, [unnormal](https://de.wiktionary.org/wiki/unnormal) extremely, [alda](https://www.thelocal.de/20200218/german-word-of-the-day-alter) Alter, `jtz` jetzt, `vll` vielleicht and `wasn` was denn ([MultiLexNorm](https://huggingface.co/datasets/robvanderg/MultiLexNorm)).
Alone: [n8](https://en.wiktionary.org/wiki/n8) good night, [bodenlos](https://en.wiktionary.org/wiki/bodenlos) outrageous, [ehre](https://en.wiktionary.org/wiki/ehre) respect.

**Russian**: [мб](https://en.wiktionary.org/wiki/%D0%BC%D0%B1) может быть, [хз](https://en.wiktionary.org/wiki/%D1%85%D0%B7) не знаю, [ток](https://en.wiktionary.org/wiki/%D1%82%D0%BE%D0%BA) только, [прост](https://en.wiktionary.org/wiki/%D0%BF%D1%80%D0%BE%D1%81%D1%82) просто, [тож](https://en.wiktionary.org/wiki/%D1%82%D0%BE%D0%B6) тоже, [эт](https://en.wiktionary.org/wiki/%D1%8D%D1%82) это, [ваще](https://en.wiktionary.org/wiki/%D0%B2%D0%B0%D1%89%D0%B5) вообще, [поч](https://en.wiktionary.org/wiki/%D0%BF%D0%BE%D1%87) почему, [лан](https://en.wiktionary.org/wiki/%D0%BB%D0%B0%D0%BD) ладно, [пон](https://en.wiktionary.org/wiki/%D0%BF%D0%BE%D0%BD) понятно, [пж](https://en.wiktionary.org/wiki/%D0%BF%D0%B6) пожалуйста, [плиз](https://en.wiktionary.org/wiki/%D0%BF%D0%BB%D0%B8%D0%B7) пожалуйста, [спс](https://en.wiktionary.org/wiki/%D1%81%D0%BF%D1%81) спасибо, [акк](https://en.wiktionary.org/wiki/%D0%B0%D0%BA%D0%BA) аккаунт, [ии](https://en.wiktionary.org/wiki/%D0%B8%D0%B8) ИИ, [др](https://en.wiktionary.org/wiki/%D0%B4%D1%80) "с др", happy birthday, [катка](https://en.wiktionary.org/wiki/%D0%BA%D0%B0%D1%82%D0%BA%D0%B0) a match, [ппц](https://en.wiktionary.org/wiki/%D0%BF%D0%BF%D1%86) a curse,
[сча](https://en.wiktionary.org/wiki/%D1%81%D0%B5%D0%B9%D1%87%D0%B0%D1%81) сейчас, [крч](https://ru.wiktionary.org/wiki/%D0%BA%D1%80%D1%87) короче, [збс](https://ru.wiktionary.org/wiki/%D0%B7%D0%B1%D1%81) great, [рофл](https://ru.wiktionary.org/wiki/%D1%80%D0%BE%D1%84%D0%BB) a joke, [го](https://ru.wiktionary.org/wiki/%D0%B3%D0%BE) let's,
[скока and тока](https://elon.io/grammar/russian/regional/colloquial-vs-standard) сколько, только, [ку](https://terminy.info/jargon/dictionaries-of-teen-slang/ku) hi, [дароу](https://terminy.info/jargon/dictionaries-of-teen-slang/darou) hi, [рил](https://terminy.info/jargon/dictionaries-of-teen-slang/ril) реально, [бтв](https://terminy.info/jargon/dictionaries-of-teen-slang/btv) кстати,
[впадлу](https://terminy.info/jargon/dictionaries-of-teen-slang/vpadlu) can't be bothered, [офк](https://antislang.ru/%D0%B7%D0%BD%D0%B0%D1%87%D0%B5%D0%BD%D0%B8%D0%B5-%D1%81%D0%BB%D0%BE%D0%B2%D0%B0/%D0%BE%D1%84%D0%BA) of course, [всм](https://terminy.info/jargon/dictionaries-of-teen-slang/vsm) в смысле, [анлак](https://cyber.sports.ru/cs/blogs/3583339.html) bad luck, [тг](https://mel.fm/novosti/473298-tg-gosting-i-ril-nazvany-samyye-populyarnyye-slengovyyeslova-kotoryye-ispolzuyut-rossiyane) Telegram,
[лудик and деп](https://www.psychologies.ru/articles/kto-takie-ludiki-i-chto-takoe-depy-kak-lyubov-k-investiciyam-i-legkomu-zarabotku-stala-memom/) a gambler, a deposit, [лудка](https://speach.uk/terms/ludka) gambling. `плз` is пожалуйста and `скок` a short скока. Alone: [нзч](https://terminy.info/jargon/dictionaries-of-teen-slang/nzch) you're welcome.

**Polish**: [beka](https://en.wiktionary.org/wiki/beka) funny, [nwm](https://en.wiktionary.org/wiki/nwm) nie wiem, [mordo](https://en.wiktionary.org/wiki/mordo) mate, [rel](https://pl.wiktionary.org/wiki/rel) I agree, [wsm](https://www.eska.pl/news/imo-wsm-btw-co-oznaczaja-mlodziezowe-skory-tego-na-pewno-nie-wiedziales-aa-fFUu-sXKt-pQVm.html) w sumie, [zw](https://www.eska.pl/news/mlodziezowe-skroty-2019-co-znacza-kmwtw-zw-imo-btw-idk-poznaj-jezyk-nastolatkow-aa-zss1-31eB-sFmZ.html) zaraz wracam, `okurwa` o kurwa in one word.
Alone: [git](https://en.wiktionary.org/wiki/git) fine, [jprdl](https://en.wiktionary.org/wiki/jprdl) a curse, [sztos](https://en.wiktionary.org/wiki/sztos) great.

**Turkish**: [tmm](https://en.wiktionary.org/wiki/tmm) tamam, [moruk](https://en.wiktionary.org/wiki/moruk) mate, [cnm](https://turkishclass101.com/blog/?p=2257) canım. Alone: [sg](https://en.wiktionary.org/wiki/sg) siktir git (inside a line it was a game's word 7 times in 8), [sa](https://en.wiktionary.org/wiki/sa) selamün aleyküm, [dimi](https://en.wiktionary.org/wiki/dimi) değil mi.

Left as typed where the words around say something else: "we are the champions", "la ps 5", "50 мб", "тик ток", "im safe", "gold digger", "a tropa do exército", "fazer a resenha do filme", "ficou brabo" (angry), "meu kd", "пошли на каток", "джони деп", "ответ прост", "сыграем в го", "ток" and "тока" beside a wire or a volt, `деп` where Kazakh says "that", "quedó manco" beside a hand, "das ist unnormal", "hab ka Zeit", "bir moruk", "o zw. zawodowym", `nms` said for "nomás". Found by reading what changed in 3.8 million Tatoeba sentences, 3.6 million film subtitles and 135,000 chat lines of these six languages.

| Word | Why it is left out |
| --- | --- |
| es `q` `pq` `xq` `tmb` `porfa` `k`, pt `q` `n` `vc` `mt` `tb` `pq` `obg`, ru `щас` `норм` `че` `чел` `кста`, de `aufm` `ausm` `nen`, tr `bi` `şuan` `nolur` `burda` and typed -yo | Google already gets them, or is no better with them in full |
| es `nose` `wn` `weon` | "no se" before a verb; a friend or an idiot: the readers were split |
| tr `oç` `tşk` alone on a line | Read without their marks they are OC, and TSK, the army |
| es `predi`, pt `bgl` `bglh`, ru `седня` `чтоль` `споки`, tr `eyw` | Better in full, but no page found that gives the word |
| ru `харош` | "Well done", and "enough" |
| pt `fds` | "foda-se" and the weekend |
| pt `rlx` `mó` `dahora`, de `net` `vlt` `einf` `diggi`, ru `ща` `тя` `мя` `чет` `пох` `бл` `пздц` `гоу`, pl `cb` | No better, or as often worse, for the two readers |
| tr `aq` `amq` `mk` | Google turns the curse in full into "I swear" or an insult to someone else: 120 readings better and 59 worse, and `aq` is also a raid |
| ru `бб` | Goodbye, and a Dota team |
| de `gef` `nh` `hs` | Several senses, no page |

What was looked at and what was taken:

| Source | Licence | Use |
| --- | --- | --- |
| English Wiktionary, extracted by [kaikki.org](https://kaikki.org/dictionary/) (and the Russian, German, Polish, Portuguese, Spanish and Turkish ones) | CC BY-SA | Finding and checking words. No definition copied |
| [MultiLexNorm](https://huggingface.co/datasets/robvanderg/MultiLexNorm) (es, de, tr, ru) | Not stated on this copy; two mirrors say CC BY 4.0 and CC BY-NC-SA 4.0 | Read as the strictest: checking spellings only |
| [Daankular/twitch-chat](https://huggingface.co/datasets/Daankular/twitch-chat) | "other", no terms given | Counting and measuring, outside the repository. No line, no name kept here |
| [Toygar](https://huggingface.co/datasets/Toygar/turkish-offensive-language-detection) (CC BY 2.0), [yankihue](https://huggingface.co/datasets/yankihue/tweets-turkish) (none given), [amgadhasan](https://huggingface.co/datasets/amgadhasan/arabic_tweets_dialects) (MIT) | as said | Turkish and Arabic tweets, counting only |
| [internet-slang-ru](https://huggingface.co/datasets/PlatinumKub/internet-slang-ru) | CC BY 4.0 | Looked at, not taken: it explains words, it does not put them in a sentence |
| [turkish-text-normalization-1m](https://huggingface.co/datasets/GoktugD/turkish-text-normalization-1m) | CC0 | Not taken: made by a program, not typed by people |
| [polish_youth_slang_classification](https://huggingface.co/datasets/jziebura/polish_youth_slang_classification) | none given | Not taken |

## Portuguese

| Word | In full | Pages |
| --- | --- | --- |
| `tbm` `hj` `agr` `mto` `qnd` | também, hoje, agora, muito, quando | [1](https://thebrazilianways.com/how-brazilians-text-the-abbreviations-you-should-know/) [2](https://philipebrazuca.com/pt-br/girias-de-internet-em-portugues/) |
| `vcs` `vdd` `oq` `ngm` `dnv` | vocês, verdade, o que, ninguém, de novo | [1](https://caminhoslanguages.com/br/blog/brazilian-internet-slang/) [2](https://rioandlearn.com/brazilian-slang-dictionary/) |
| `qm` | quem | [1](https://verbeto.com/portuguese-words/texting-abbreviations) [2](https://streetsmartbrazil.com/texting-abbreviations-brazilians-use/) |
| `mn` | mano | [1](https://streetsmartbrazil.com/texting-abbreviations-brazilians-use/) [2](https://gshow.globo.com/tv/mais-voce/noticia/veja-lista-de-abreviacoes-usadas-pelos-jovens-em-troca-de-mensagens-na-internet.ghtml) |
| `tamo` | estamos | [1](https://thebrazilianways.com/how-brazilians-text-the-abbreviations-you-should-know/) [2](https://en.wiktionary.org/wiki/tamo) |
| `krl` | caralho | [1](https://verbeto.com/portuguese-words/texting-abbreviations) [2](https://en.wiktionary.org/wiki/krl) |
| `carai` | caralho | [1](https://en.wiktionary.org/wiki/carai) [2](https://silviogommes.blogspot.com/2017/03/dicionario-giriogues-dialetal-brasileiro_6.html) |
| `td` before bem, bom, certo, isso | tudo | [1](https://verbeto.com/portuguese-words/texting-abbreviations) [2](https://thebrazilianways.com/how-brazilians-text-the-abbreviations-you-should-know/) |

## French

| Word | In full | Pages |
| --- | --- | --- |
| `bcp` `mtn` | beaucoup, maintenant | [1](https://www.mimichat.fr/wp/lexique-abreviations-tchat/) [2](https://libekoo.me/guides/lexique-du-tchat/) |
| `msg` | message | [1](https://www.mimichat.fr/wp/lexique-abreviations-tchat/) [2](https://lingoculture.com/blog/vocab/french-texting/) |
| `tqt` | ne t'inquiète pas | [1](https://www.mimichat.fr/wp/lexique-abreviations-tchat/) [2](https://lingoculture.com/blog/vocab/french-texting/) |
| `dcp` | du coup | [1](https://libekoo.me/guides/lexique-du-tchat/) [2](https://meltingmots.com/blog/mdr-ptdr-slt-jpp-le-dico-des-abreviations-du-tchat/) |
| `ducoup` | du coup | [1](https://fr.wiktionary.org/wiki/ducoup) [2](https://presse.signesetsens.com/webinaire/les-abreviations-courantes-en-langage-sms-et-leurs-significations.html) |
| `qd` | quand | [1](https://fr.wiktionary.org/wiki/qd) [2](https://preply.com/fr/blog/abreviations-en-francais/) |
| `vrm` | vraiment | [1](https://fr.wiktionary.org/wiki/vrm) [2](https://lingoculture.com/blog/vocab/french-texting/) |
| `trkl` | tranquille | [1](https://fr.vikidia.org/wiki/Liste_d%27abr%C3%A9viations_SMS) [2](https://thesis.dial.uclouvain.be/bitstreams/242c4881-b0f5-444e-a8e5-d01262777a0c/download) |
| `stv` | si tu veux | [1](https://thesis.dial.uclouvain.be/bitstreams/242c4881-b0f5-444e-a8e5-d01262777a0c/download) [2](https://www.paysansdelaloire.fr/articles/decoder-ce-que-disent-les-jeunes-88480/) |
| `jsuis` `jpense` | je suis, je pense | [1](https://libekoo.me/guides/lexique-du-tchat/) [2, the rule](https://sms.linguistik.uzh.ch/_media/03_processing/normalization_fra.pdf) |
| `jme` | je me | [1](https://fr.wiktionary.org/wiki/jme) [2](https://www.ohlalafrenchcourse.com/en/blog/article/35-spoken-french-shortcuts-to-finally-understand-native-speakers) |
| `jvais` `jveux` `jcrois` | je vais, je veux, je crois | Both pages give the rule, not these spellings: `je` loses its e before any verb, and is glued to it. [1](https://www.lawlessfrench.com/grammar/informal-pronouns/) [2](https://sms.linguistik.uzh.ch/_media/03_processing/normalization_fra.pdf) |
| `en sah` `sah quel plaisir` `t'es sah` | franchement, franchement quel plaisir, t'es sérieux | [1](https://www.laculturegenerale.com/sah-definition-signification-origine-arabe/) [2](https://www.lefigaro.fr/langue-francaise/expressions-francaises/sah-quel-plaisir-que-veut-dire-cette-expression-adolescente-20221024) |
| `tt` in fixed phrases | tout | [1](https://preply.com/fr/blog/abreviations-en-francais/) [2](https://www.mimichat.fr/wp/lexique-abreviations-tchat/) |

## Dutch

| Word | In full | Pages |
| --- | --- | --- |
| `gwn` `sws` `idd` `wrm` `vgm` | gewoon, sowieso, inderdaad, waarom, volgens mij | [1](https://learn-dutch.com/blog/dutch-texting-abbreviations) [2](https://doenormaal.app/dutch-texting-abbreviations/) |
| `ipv` | in plaats van | [1](https://doenormaal.app/dutch-texting-abbreviations/) [2](https://diydutch.com/dutch-chat-slang/) |
| `eig` | eigenlijk | [1](https://schrijf.be/nl/blog/sms-taal) [2](https://en.wiktionary.org/wiki/eig) |
| `kheb` | ik heb | [1](https://elon.io/grammar/dutch/register/chat-and-texting) [2](https://repository.uantwerpen.be/docman/irua/58b41c/139101.pdf) |
| `goe` | goed | [1](https://www.vlaanderen.be/team-taaladvies/taaladviezen/tussentaal-kenmerken) [2](https://www.dialectloket.be/tekst/sociolinguistiek/jongerentaal/chattaal/) |
| `waggie` | auto | [1](https://webwoordenboek.nl/kenniscentrum/wat-is-een-waggie) [2](https://en.wiktionary.org/wiki/waggie) |

## Turkish

| Word | In full | Pages |
| --- | --- | --- |
| `knk` | kanka | [1](https://www.turkish.academy/post/texting-and-internet-slang-in-turkish) [2](https://turklogic.com/blog/turkish-slang-and-texting-abbreviations-kanka-tmm-slm/) |
| `amk` | amına koyayım | [1](https://www.turkish.academy/post/texting-and-internet-slang-in-turkish) [2](https://www.wikiwand.com/en/dictionary/amk) |
| `olm` | oğlum | [1](https://www.turkish.academy/post/texting-and-internet-slang-in-turkish) [2](https://en.wiktionary.org/wiki/olm) |
| `geliyo` `diyo` `oluyo` | geliyor, diyor, oluyor | Both pages give the rule, -yor typed -yo. [1](https://dergipark.org.tr/tr/download/article-file/6269638) [2](https://elon.io/grammar/turkish/register/colloquial) |
| `bişi` | bir şey, except beside words of cooking: it is also a fried dough | [1](https://en.wiktionary.org/wiki/bi%C5%9Fi) [2](https://trykaiwa.com/blog/turkish-social-media-language-guide-realistic) |

## Romanian

| Word | In full | Pages |
| --- | --- | --- |
| `plm` | pula mea | [1](https://en.wiktionary.org/wiki/plm) [2](https://journals.unibuc.ro/index.php/tal/article/view/1345) |
| `nush` | nu știu | [1](https://www.lovelanguages.io/learn/en/ro/romanian-texting-slang-chat-with-your-partner/) [2](https://acedtraduceri.ro/traducerea-conversatiilor-din-mediul-online/) |
| `bn` | bine | [1](https://www.lovelanguages.io/learn/en/ro/romanian-texting-slang-chat-with-your-partner/) [2](https://acedtraduceri.ro/traducerea-conversatiilor-din-mediul-online/) |
| `mn` | mine | [1](https://journals.unibuc.ro/index.php/tal/article/view/1345) [2](https://www.libertatea.ro/stiri/dictionar-de-prescurtari-pentru-parinti-bagaciosi-afla-ce-scrie-copilul-tau-pe-mess-1125958) |

## Japanese, Korean, Chinese, Vietnamese, Thai, Indonesian

`src/content/asianSlang.ts`, and the `vi` and `id` rows of `ABBREVIATED`. Read on 2026-12-28 and 2026-12-29. Each word has at least one source that
gives its sense, and Google was wrong before and right after, in English and French.

**How they were found.** By frequency in public corpora, never copied here: 236,325 Japanese and 21,534 Chinese lines of virtual streamers' chats, 393,609 Chinese
video comments, 10,463 Vietnamese, 21,628 Thai and about 5,000 Indonesian comments, 1,000 Korean stream chat lines. The most frequent miss of all is
`丸辣`, "it's over", which Google reads as "spicy pills": 1,843 lines are nothing else.

**What it is worth.** Two rounds. The first one, on 344 lines, was used to correct the table. The second, on 242 other lines (161 real, 81 written for it), was read once,
blind, by two separate readings of one model, in French and English. Both passed all 28 hidden controls. A line counts when both found the whole of it right:

| Language | Lines | Right before | Right after | Both prefer the new one | Both prefer the old one |
| --- | --- | --- | --- | --- | --- |
| Japanese | 60 | 8 | 40 | 48 | 4 |
| Korean | 21 | 1 | 16 | 17 | 1 |
| Chinese | 67 | 3 | 45 | 55 | 4 |
| Vietnamese | 48 | 13 | 29 | 30 | 7 |
| Thai | 29 | 7 | 25 | 20 | 0 |
| Indonesian | 17 | 2 | 11 | 15 | 0 |

On the 161 real lines alone: 21 before, 99 after. These are only lines the table changes, not a share of the chat. Two readings of one model agree more than two people would: a first
second judge, another model, failed 3 of 8 controls in the first round and was not used. No native speaker has read any of this. A code review then narrowed two dozen rules (`三小時`, `ラーメン限定`, "突破防线", `1 v 1`):
5 of the 242 lines leave differently since, and were not read again. On 10,789 ordinary lines of this repository's test
corpora, in every language, nothing changed that should not.

**The language of the line.** The words inside a sentence wait for the line to be in that language. Chinese is also known by its characters where nothing names it, and eleven Indonesian
words that only Indonesian and Malay write are read in a line without a language: 3,840 of 4,909 real Indonesian lines had none.

### Words

| Language | Words | Source |
| --- | --- | --- |
| ja | [スパチャ](https://en.wiktionary.org/wiki/スパチャ), [同接](https://en.wiktionary.org/wiki/同接), [メン限](https://en.wiktionary.org/wiki/メン限), [ワンチャン](https://en.wiktionary.org/wiki/ワンチャン), [詰む](https://en.wiktionary.org/wiki/詰む), [台パン](https://en.wiktionary.org/wiki/台パン), [チーター](https://en.wiktionary.org/wiki/チーター), [垢](https://en.wiktionary.org/wiki/垢), [垢BAN](https://en.wiktionary.org/wiki/垢BAN), [鯖](https://en.wiktionary.org/wiki/鯖), [枠](https://en.wiktionary.org/wiki/枠), [歌枠](https://en.wiktionary.org/wiki/歌枠), [オワコン](https://en.wiktionary.org/wiki/オワコン), [オワタ](https://en.wiktionary.org/wiki/オワタ), [爆死](https://en.wiktionary.org/wiki/爆死), [神回](https://en.wiktionary.org/wiki/神回), [神ゲー](https://en.wiktionary.org/wiki/神ゲー), [草](https://en.wiktionary.org/wiki/草), [初見](https://en.wiktionary.org/wiki/初見), [せやな](https://en.wiktionary.org/wiki/せやな), [kwsk](https://en.wiktionary.org/wiki/kwsk), [ktkr](https://en.wiktionary.org/wiki/ktkr), [ノシ](https://en.wiktionary.org/wiki/ノシ), [あざまる](https://en.wiktionary.org/wiki/あざまる), [あたおか](https://en.wiktionary.org/wiki/あたおか), [はよ](https://en.wiktionary.org/wiki/はよ), [あーね](https://en.wiktionary.org/wiki/あーね), [り](https://en.wiktionary.org/wiki/り), [りょ](https://en.wiktionary.org/wiki/りょ), [メンブレ](https://en.wiktionary.org/wiki/メンブレ), [ぴえん](https://en.wiktionary.org/wiki/ぴえん), [乙](https://en.wiktionary.org/wiki/乙) | English Wiktionary |
| ja | リスキル (killed on respawn), 萎える | [Japanese Wiktionary](https://ja.wiktionary.org/wiki/リスキル), [Jisho](https://jisho.org/word/萎える) |
| ja | ないすぅ, つっよ, はっや, うっま | Spellings of ナイス, 強い, 速い and 上手い as they sound |
| ko | [방종](https://en.wiktionary.org/wiki/방종), [국룰](https://en.wiktionary.org/wiki/국룰), [현타](https://en.wiktionary.org/wiki/현타), [텐션](https://en.wiktionary.org/wiki/텐션), [찐](https://en.wiktionary.org/wiki/찐), [까비](https://en.wiktionary.org/wiki/까비), [ㄲㅂ](https://en.wiktionary.org/wiki/ㄲㅂ), [ㅇㅈㄹ](https://en.wiktionary.org/wiki/ㅇㅈㄹ), [혜자](https://en.wiktionary.org/wiki/혜자), [창렬](https://en.wiktionary.org/wiki/창렬) | English Wiktionary |
| ko | 억까, 빡종, 즐찾, 말넘심 | The notes of [LiveChatBench](https://huggingface.co/datasets/naruto-soop/LiveChatBench), and 즐찾 its translations |
| zh | [主播](https://en.wiktionary.org/wiki/主播), [實況主](https://en.wiktionary.org/wiki/實況主), [彈幕](https://en.wiktionary.org/wiki/彈幕), [蚌埠住](https://en.wiktionary.org/wiki/蚌埠住), [紅溫](https://en.wiktionary.org/wiki/紅溫), [寄](https://en.wiktionary.org/wiki/寄), [破防](https://en.wiktionary.org/wiki/破防), [吃瓜](https://en.wiktionary.org/wiki/吃瓜), [開黑](https://en.wiktionary.org/wiki/開黑), [爺青回](https://en.wiktionary.org/wiki/爺青回), [擺爛](https://en.wiktionary.org/wiki/擺爛), [拉胯](https://en.wiktionary.org/wiki/拉胯), [沙雕](https://en.wiktionary.org/wiki/沙雕), [白嫖](https://en.wiktionary.org/wiki/白嫖), [下播](https://en.wiktionary.org/wiki/下播), [舔狗](https://en.wiktionary.org/wiki/舔狗), [抽象](https://en.wiktionary.org/wiki/抽象), [開掛](https://en.wiktionary.org/wiki/開掛), [奧利給](https://en.wiktionary.org/wiki/奧利給), [開台](https://en.wiktionary.org/wiki/開台), [抖內](https://en.wiktionary.org/wiki/抖內), [母湯](https://en.wiktionary.org/wiki/母湯), [洗版](https://en.wiktionary.org/wiki/洗版), [三小](https://en.wiktionary.org/wiki/三小), [484](https://en.wiktionary.org/wiki/484), [94](https://en.wiktionary.org/wiki/94), [87](https://en.wiktionary.org/wiki/87), [水啦](https://en.wiktionary.org/wiki/水啦), [北七](https://en.wiktionary.org/wiki/北七), [幹話](https://en.wiktionary.org/wiki/幹話) | English Wiktionary |
| zh | [yyds](https://en.wiktionary.org/wiki/yyds), [NB](https://en.wiktionary.org/wiki/NB), [xswl](https://en.wiktionary.org/wiki/xswl), [u1s1](https://en.wiktionary.org/wiki/u1s1), [yysy](https://en.wiktionary.org/wiki/yysy), [tmd](https://en.wiktionary.org/wiki/tmd), [woc](https://en.wiktionary.org/wiki/woc), [tql](https://en.wiktionary.org/wiki/tql), [nsdd](https://en.wiktionary.org/wiki/nsdd) | English Wiktionary |
| zh | awsl, dbq, xdm, bdjw, gkd, plmm, zqsg, srds, bushi | [nbnhhsh](https://github.com/itorr/nbnhhsh) |
| zh | 丸辣, 不响丸辣 | [1](http://www.guangyuanol.cn/news/baike/2024/0731/1276087.html) [2](http://anhees.com/contentor/zht/baosi-wanla-shenmeyisi.html) |
| zh | 布豪, 神金, 芜湖起飞, 火钳刘明 | Moegirlpedia: [1](https://zh.moegirl.org.cn/三角洲行动/梗) [2](https://zh.moegirl.org.cn/谐音梗) [3](https://zh.moegirl.org.cn/火钳刘明) |
| zh | 爷青结 | [Chinese Wikipedia](https://zh.wikipedia.org/wiki/中国大陆网络语言列表) |
| zh | 台主 | [uptogo](https://uptogo.com.tw/娛樂/直播主-台灣叫什麼？/), as a search engine quotes it |
| vi | [mn](https://en.wiktionary.org/wiki/mn), [ae](https://en.wiktionary.org/wiki/ae), [v](https://en.wiktionary.org/wiki/v), [j](https://en.wiktionary.org/wiki/j), [t](https://en.wiktionary.org/wiki/t), [b](https://en.wiktionary.org/wiki/b), [vs](https://en.wiktionary.org/wiki/vs), [vk](https://en.wiktionary.org/wiki/vk), [ck](https://en.wiktionary.org/wiki/ck), [ny](https://en.wiktionary.org/wiki/ny), [mk](https://en.wiktionary.org/wiki/mk), [khum](https://en.wiktionary.org/wiki/khum), [đ](https://en.wiktionary.org/wiki/đ), [vl](https://en.wiktionary.org/wiki/vl), [vcl](https://en.wiktionary.org/wiki/vcl), [clgt](https://en.wiktionary.org/wiki/clgt), [gà](https://en.wiktionary.org/wiki/gà), [toang](https://en.wiktionary.org/wiki/toang), [u là trời](https://en.wiktionary.org/wiki/u_là_trời), [khô máu](https://en.wiktionary.org/wiki/khô_máu), [tạch](https://en.wiktionary.org/wiki/tạch) | English Wiktionary |
| vi | r, z, ng, ngta, mng, cta, cx, nma, nhma, trc, hqua, lm, ms, nx, nch, ns, bt, bth, iu, thui, zui, xl, sn, qtam, cty, đt, hok, hong and their variants | [ViLexNorm](https://aclanthology.org/2024.eacl-long.85), as its annotators write them in full |
| vi | ét o ét | [Glints](https://glints.com/vn/blog/ngon-ngu-gen-z/) |
| th | [งับ](https://en.wiktionary.org/wiki/งับ), [คูม](https://en.wiktionary.org/wiki/คูม), [หัวร้อน](https://en.wiktionary.org/wiki/หัวร้อน), [กาก](https://en.wiktionary.org/wiki/กาก), [ปังปุริเย่](https://en.wiktionary.org/wiki/ปังปุริเย่), [แกง](https://en.wiktionary.org/wiki/แกง), [นก](https://en.wiktionary.org/wiki/นก), [ตุย](https://en.wiktionary.org/wiki/ตุย), [นอยด์](https://en.wiktionary.org/wiki/นอยด์), [บ้ง](https://en.wiktionary.org/wiki/บ้ง), [มะรุ](https://en.wiktionary.org/wiki/มะรุ), [อัลไล](https://en.wiktionary.org/wiki/อัลไล), [สัส](https://en.wiktionary.org/wiki/สัส), [โป๊ะแตก](https://en.wiktionary.org/wiki/โป๊ะแตก) | English Wiktionary |
| th | ขิต, ตัวตึง | [Thai Wiktionary](https://th.wiktionary.org/wiki/ขิต), [Thairath](https://www.thairath.co.th/lifestyle/life/2530578) |
| id | [mabar](https://en.wiktionary.org/wiki/mabar), [gabut](https://en.wiktionary.org/wiki/gabut), [baper](https://en.wiktionary.org/wiki/baper), [bocil](https://en.wiktionary.org/wiki/bocil), [bucin](https://en.wiktionary.org/wiki/bucin), [anjir](https://en.wiktionary.org/wiki/anjir), [bjir](https://en.wiktionary.org/wiki/bjir), [kuy](https://en.wiktionary.org/wiki/kuy), [skuy](https://en.wiktionary.org/wiki/skuy), [sabi](https://en.wiktionary.org/wiki/sabi), [halu](https://en.wiktionary.org/wiki/halu), [nolep](https://en.wiktionary.org/wiki/nolep), [komuk](https://en.wiktionary.org/wiki/komuk), [cupu](https://en.wiktionary.org/wiki/cupu) | English Wiktionary |
| id | njir, bsk, sotoy, gws | [kamus-alay](https://github.com/nasalsabila/kamus-alay), [indonesian-slang-lexicon](https://huggingface.co/datasets/LorthGyu/indonesian-slang-lexicon) |

`主播` leaves as "streamer": every Chinese word for it came back as "anchor" or "live broadcast host", and the French "ancre" is the one of a ship.

### Projects and corpora

Nothing was copied from any of them: no line, no table. Meanings were looked up one word at a time.

| Source | Licence | Used |
| --- | --- | --- |
| [Sensai](https://github.com/holodata/sensai-dataset) (stream chat, ja and others) | ODC PDDL | Counted and measured |
| [LiveChatBench](https://huggingface.co/datasets/naruto-soop/LiveChatBench) (ko) | Apache-2.0 | Counted, measured, meanings |
| [Wisesight](https://huggingface.co/datasets/pythainlp/wisesight_sentiment) (th) | CC0-1.0 | Counted and measured. Comments on brands, not a stream |
| [nbnhhsh](https://github.com/itorr/nbnhhsh) (zh) | Apache-2.0 | Meanings only: up to thirty guesses for one word, too loose to take in |
| [indonesian-slang-lexicon](https://huggingface.co/datasets/LorthGyu/indonesian-slang-lexicon) | MIT | Meanings only: 520 words, some doubtful (`bgst` as "banget") |
| [ViLexNorm](https://aclanthology.org/2024.eacl-long.85) | CC BY-NC-SA 4.0 | Counted and measured, not copied |
| [MultiLexNorm](https://huggingface.co/datasets/robvanderg/MultiLexNorm) (ja, ko, th, vi, id) | None stated | Counted and measured, not copied |
| [MultiLexNorm 2026](https://huggingface.co/datasets/weerayut/multilexnorm2026-full-pub) | None stated, behind a sign-in | Not opened |
| [kamus-alay](https://github.com/nasalsabila/kamus-alay) | None stated | Counted and measured, not copied |
| [danmaku](https://huggingface.co/datasets/wybxc/danmaku) (zh) | None stated | Counted and measured, not copied |
| [Wiktionary](https://kaikki.org/), through kaikki.org | CC BY-SA | Meanings only |
| [korean_slangData](https://huggingface.co/datasets/Ash-Hun/korean_slangData) | MIT | Set aside: a list with no meanings |
| [thai-social-slang-dict](https://huggingface.co/datasets/Thassanawalai/thai-social-slang-dict) | None stated | Set aside: eighteen pairs |
| [twitchchat](https://huggingface.co/datasets/Zikok/twitchchat) | CC BY 4.0 | Set aside: English channels only |
| [twitch-chat](https://huggingface.co/datasets/Daankular/twitch-chat) | "Other" | Set aside: licence unclear |

### Left as typed

| Language | Word | Why |
| --- | --- | --- |
| vi | `ko` `k` `kh` `đc` `dc` `e` `a` `lun` `hnay` | Google already gets them: no gain, word by word |
| vi | `ck` away from the family | "chồng", a bank transfer (chuyển khoản) or a final (chung kết) |
| vi | `bít` `hong` `thui` `ròi` in "bít tết", "Hong Kong", "tối thui", "rạch ròi" | A steak, a city, pitch dark, clear-cut. Read in 600,000 film subtitles, where an accent typed apart from its letter also cut "chút" into "chú" and `t` |
| vi | `m` `c` `bh` `ntn` `bn` `tr` `cs` `s` `h` | Two senses each in the corpora (`m` is "mày" 294 times and "mình" 45) |
| id | `yg` `bgt` `gk` `udh` `klo` `jgn` and thirty more | Google already gets them: measured one by one, no gain |
| id | `mantap` `kocak` `gokil` `santuy` `mager` | Already understood |
| id | `gas` `beban` `sepuh` `receh` `garing` `ampas` | An ordinary word as often |
| id | `gaskeun` `sawer` `ajg` `gblk` `bgsd` `ngab` | No page read gives them, or one only and no gain |
| th | `ผช` `ผญ` `คับ` `ป่ะ` `เรย` `จุง` `กุ` | Already understood |
| th | `ตึง` `ปัง` `เท` `เกลือ` `โปร` `ตี้` `จึ้ง` | An ordinary word as often, or no page found |
| ko | `뱅온` `뱅종` `휴방` `저챗` `도네` `하꼬` `트수` | Google is wrong ("Bang On", "Closed today"), but no readable page defines them |
| ko | `ㅇㅈ` | Left before for its second sense. All 29 notes of LiveChatBench say "agreed" |
| ko | `지린다` `오졌다` `개꿀` `폼 미쳤다` | No page found with the chat sense |
| ja | `推し` `沼る` `エグい` `凸` `助かる` `ワロタ` | No plain word fits every line, or already understood |
| zh | `难绷` `虾头` `夺少` `补药` `泥嚎` `蒸蚌` | Google is wrong, but no page found |
| zh | `急了` `典` `上头` `下饭` `牛` `菜` `草` `6` | An ordinary sense as often |
| zh | `byd` `wc` `sb` `cnm` `nm` | A car maker, a toilet, "somebody", a number of nanometres: a wrong insult is worse than none |

### Questions for someone who lives in these chats

1. ko: is `ㅇㅈ` ever anything but "agreed" in a stream's chat? If not, it can be said in full.
2. ko: are 뱅온, 뱅종, 휴방, 저챗, 도네 and 하꼬 "stream on", "stream off", "no stream today", "just chatting", "donation" and "a small streamer"?
3. zh: is `难绷` "I can hardly keep a straight face", or "this is hard to take"? Is `虾头` always `下头`?
4. zh: does `streamer` in Latin letters read well to a Japanese or Korean reader, once translated?
5. ja: what is `推し` in one plain word, and `助かる` under a sneeze or a yawn?
6. vi: `m` said to the streamer, "mày" or "mình"? Is `t` too rude to be "tôi"?
7. th: is `ตึง` alone praise in a game's chat? Is `โปร` a cheat, or a pro player?
8. id: does `anjir` at the end of a line say more than "wow"? Is `gas` always "let's go"?

## Left out

| Language | Word | Why |
| --- | --- | --- |
| pt | `aq` | "aqui", and an insult in Turkish chats |
| pt | `td` elsewhere | "tudo" or "todo" ("td mundo") |
| pt | `slc` | "você é louco" on two pages, "se liga" or "sei lá" on [a third](https://www.semanticar.com.br/blog/abreviacoes-internet-significado) |
| pt | `paia` | "ruim", and a sausage in [Priberam](https://dicionario.priberam.org/paia) |
| pt | `ent` `crl` | One page (Wiktionary) |
| pt | `nois` `homi` | No page gives them so spelled as a chat abbreviation. "nóis" has its accent there |
| fr | `tt` elsewhere | "tout", "toute", "toutes", "tous", and "t'étais" or "tais-toi" on some pages |
| fr | `sah` alone | "vraiment", "sérieux" or "sincère": no single word fits, says [this page](https://www.dictionnaires.com/ado/sah.html) |
| fr | `dinguerie` | Something stupid or something great, says [this lexicon](https://julienbarret.com/wp-content/uploads/2023/11/APPRENDS-LES-BAILS-lexique-du-91-Julien-Barret.pdf) |
| fr | `cmb` `fdp` | "combien" or an insult; an insult or "frais de port". Both in [the Wiktionnaire's list](https://fr.wiktionary.org/wiki/Annexe:Liste_de_termes_d%E2%80%99argot_Internet) |
| fr | `vasy` | Pages have "vazy" and "vazi", not this spelling |
| fr | `ref` | "référence", a referee, a referral |
| tr | `aq` `mk` | Also a raid and Mortal Kombat |
| tr | `olum` | "oğlum", and "ölüm" (death) without its dots |
| tr | `bide` | "bir de", and the bathroom fixture |
| tr | `hb` | "hoş bulduk", and a large online shop in everyday typing |
| tr | `knka` `suan` `bı` | No page found |
| ro | `vb` | "vorbim", "vorbă", "vorbește" |
