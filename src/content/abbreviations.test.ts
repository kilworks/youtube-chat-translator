import { describe, expect, it } from 'vitest';
import { spellOutAbbreviations, spellOutForLanguage } from './abbreviations';
import { linkMark } from '~/shared/links';
import { MAX_TEXT_LENGTH } from '~/shared/constants';

describe('spellOutForLanguage', () => {
  it('spells out whole words of the table of that language, in any case', () => {
    expect(spellOutForLanguage('SLK que lag pqp', 'pt')).toBe('você é louco que lag puta que pariu');
    expect(spellOutForLanguage('slkk', 'pt')).toBe('slkk');
  });

  it('touches nothing for another language or no language', () => {
    expect(spellOutForLanguage('slk pqp', 'pl')).toBe('slk pqp');
    expect(spellOutForLanguage('slk pqp', undefined)).toBe('slk pqp');
    expect(spellOutForLanguage('constructor', 'constructor')).toBe('constructor');
  });
});

describe('spellOutAbbreviations', () => {
  it('spells out whole words only, in any case', () => {
    expect(spellOutAbbreviations('NGL that was a huge L')).toBe('honestly, that was a huge loss');
    expect(spellOutAbbreviations('lmk when he goes live')).toBe('let me know when he goes live');
    expect(spellOutAbbreviations('fresh frames')).toBe('fresh frames');
  });

  it('ignores words that only exist on Object.prototype', () => {
    expect(spellOutAbbreviations('constructor toString')).toBe('constructor toString');
  });
});

/** One sentence each, as sent. Their pages and their other meanings: docs/chat-abbreviations.md. */
const SENTENCES = [
  ['idgaf what he says', "I don't give a fuck what he says"],
  ['idfk why he did that', "I don't fucking know why he did that"],
  ['idrc about the skins', "I don't really care about the skins"],
  ['idec anymore', "I don't even care anymore"],
  ['idts he already played it', "I don't think he already played it"],
  ['idgi why is it funny', "I don't get it why is it funny"],
  ['this song is special iykyk', 'this song is special if you know, you know'],
  ['the map feels empty ykwim', 'the map feels empty you know what I mean'],
  ['i am good wbu', 'i am good what about you'],
  ['wya we are waiting', 'where are you we are waiting'],
  ['wym he already left', 'what do you mean he already left'],
  ['wtv you say man', 'whatever you say man'],
  ['stfu and play the game', 'shut the fuck up and play the game'],
  ['sybau nobody asked you', 'shut the fuck up nobody asked you'],
  ['gtfo of my chat', 'get the fuck out of my chat'],
  ['gtfoh he did not win', 'get the fuck out of here he did not win'],
  ["just shoot him ffs", "just shoot him for fuck's sake"],
  ['fml i lost again', 'my life is fucked i lost again'],
  ['jfc that was close', 'fucking hell that was close'],
  ['wth is he doing', 'what the hell is he doing'],
  ['ikyfl he did not say that', "you're fucking lying he did not say that"],
  ['ihy for that joke', 'I hate you for that joke'],
  ['ily all good night', 'I love you all good night'],
  ['ilysm you made my day', 'I love you so much you made my day'],
  ['ty for the stream', 'thank you for the stream'],
  ['tysm for the sub', 'thank you so much for the subscription'],
  ['tyvm for the raid', 'thank you very much for the RAID'],
  ['nty i already ate', 'no thank you i already ate'],
  ['np man you deserve it', 'no problem man you deserve it'],
  ['yw enjoy the sub', "you're welcome enjoy the subscription"],
  ['gn everyone i am going to bed', 'good night everyone i am going to bed'],
  ['brb getting some food', 'be right back getting some food'],
  ['i gtg see you tomorrow', 'i gotta go, see you tomorrow'],
  ['i have to work ttyl', 'i have to work talk to you later'],
  ['omw to the store', 'on my way to the store'],
  ['hmu if you want to play', 'contact me if you want to play'],
  ['hey hru today', 'hey how are you today'],
  ['wsp how is the stream', "what's up how is the stream"],
  ['wsg how is the stream', "what's up how is the stream"],
  ['i bought a new mic wdyt', 'i bought a new mic what do you think'],
  ['he won the final icymi', 'he won the final in case you missed it'],
  ['oml he is so funny', 'oh my god he is so funny'],
  ['it was only one round nbd', 'it was only one round no big deal'],
  ['these mfs never learn', 'these people never learn'],
  ['smfh he died again', 'what a shame, he died again'],
  ['this team ftw', 'this team for the win'],
  ['that was tmi man', 'that was too much information man'],
  ['he nvr wins these', 'he never wins these'],
  ['are you streaming tmr', 'are you streaming tomorrow'],
  ['are you streaming tmrw', 'are you streaming tomorrow'],
  ['he told me to kys', 'he told me to kill yourself'],
  ['i lwk like this song', 'i kind of like this song'],
  ['lwk this is good', 'honestly this is good'],
] as const;

describe('chat abbreviations in a sentence', () => {
  it.each(SENTENCES)('%s', (typed, plain) => {
    expect(spellOutAbbreviations(typed)).toBe(plain);
  });

  it('are left alone in a name, a command, a hashtag, a link or a file', () => {
    for (const line of ['thanks @ngl for the help', 'type !np in the chat', '!gn is broken', 'look at #ftw', 'go to ty.com', 'see example.com/idk/wdym', 'he is stfu_guy', 'open brb.png', 'type /ty in the chat']) {
      expect(spellOutAbbreviations(line)).toBe(line);
    }
  });

  it('are left alone where they are something else in English', () => {
    for (const line of ['Ty is the best player here', 'i think Ty won', "Ty's team lost", 'put the brb screen on', 'we are gtg', "i'm gtg", 'he has 500 mb left', 'it is 5 kms away', 'lfg for ranked', 'he rq again', 'watch this g2g tip', 'playing wth others', 'are you a fan np?']) {
      expect(spellOutAbbreviations(line)).toBe(line);
    }
    // Lines of Czech, Polish and Slovak kind that the detector can read as English: "ty" is "you" there.
    for (const line of ['ty nikdy nejsi right', 'a ty vole', 'v ty hre', '1 ty stupid', 'ty elity za 1k', 'ty jestes super', 'co ty', 'a ty?']) expect(spellOutAbbreviations(line)).toBe(line);
    expect(spellOutAbbreviations('Ty for the raid')).toBe('thank you for the RAID');
    expect(spellOutAbbreviations('Ty!')).toBe('thank you!');
  });
});

describe('chat abbreviations, by what stands beside them', () => {
  it.each([
    ['idts bro', "I don't think so bro"], ['idts', "I don't think so"],
    ['ty sm for the raid', 'thank you so much for the RAID'], ['i am good no ty', 'i am good no thank you'], ['ty lol', 'thank you lol'],
    ['nvm.he left the game', 'never mind.he left the game'], ['he is good.ngl', 'he is good.honestly'], ['idc/idek what he said', "I don't care/I don't even know what he said"],
  ])('%s', (typed, plain) => {
    expect(spellOutAbbreviations(typed)).toBe(plain);
  });
});

describe('ig', () => {
  it('is "I guess" unless it names Instagram', () => {
    expect(spellOutAbbreviations('he is tired ig')).toBe('he is tired I guess');
    expect(spellOutAbbreviations('follow my ig')).toBe('follow my ig');
    expect(spellOutAbbreviations('he posted it on ig')).toBe('he posted it on ig');
  });
});

describe('W and L', () => {
  it('are a verdict only when they stand alone', () => {
    expect(spellOutAbbreviations('massive W for the streamer')).toBe('massive win for the streamer');
    expect(spellOutAbbreviations('I should cancel my L.A. trip')).toBe('I should cancel my L.A. trip');
    expect(spellOutAbbreviations('playing w/ the boys')).toBe('playing w/ the boys');
  });
});

const SAID_PLAINLY = [
    ['he is cooked', 'he is doomed'],
    ["we're so cooked", "we're so doomed"],
    ['hes cooked fr', 'hes doomed, for real'],
    ['he got cooked', 'he got destroyed'],
    ['let him cook', 'let him do it'],
    ['no cap this is good', 'seriously this is good'],
    ["that's cap", "that's a lie"],
    ['he is cracked at this game', 'he is insanely good at this game'],
    ['touch grass bro', 'go outside bro'],
    ['this song slaps', 'this song is amazing'],
    ['he is throwing the game', 'he is losing the game on purpose'],
    ['he got clapped', 'he got destroyed'],
    ['this game is mid', 'this game is mediocre'],
    ['he is so washed', 'he is not as good as before'],
    ['bro thinks he is him', 'bro thinks he is the best'],
    ['lowkey scared', 'kind of scared'],
    ['he is tilted', 'he is angry'],
    ['stop glazing him', 'stop flattering him'],
    ['lock in bro', 'stay focused bro'],
    ['he is so locked in', 'he is so focused'],
    ['we need to lock in', 'we need to stay focused'],
    ['he is good no cap', 'he is good seriously'],
    ['no cap', 'seriously'],
    ["that's all cap", "that's a lie"],
    ['you should touch grass', 'you should go outside'],
    ['bro is built different', 'bro is on another level'],
    ["it's so mid", "it's so mediocre"],
    ['stop throwing games', 'stop losing games on purpose'],
    ['he is washed', 'he is not as good as before'],
    ['that is an L take', 'that is a bad opinion'],
    ['he is so goated', 'he is so good'],
    ['a goated player', 'an amazing player'],
    ['another goated game', 'another amazing game'],
    ['he is goated', 'he is the best'],
    ["that's no cap", "that's the truth"],
    ['what a banger song', 'what a great song'],
    ['what a banger', 'what a great one'],
    ["that's a W take", "that's a good opinion"],
    ['hot take', 'controversial opinion'],
    ['lowkey this map is cursed', 'honestly this map is cursed'],
    ['this is so fire', 'this is so amazing'],
    ['this song is fire', 'this song is amazing'],
    ['stop throwing bro', 'stop losing on purpose bro'],
    ['he one tapped him', 'he killed him in one shot'],
] as const;

describe('slang the engine takes word for word', () => {
  it('is said plainly', () => {
    for (const [slang, plain] of SAID_PLAINLY) expect(spellOutAbbreviations(slang)).toBe(plain);
  });

  it('is said plainly with a name or a link after it, which travel as marks', () => {
    for (const tail of [` ${linkMark(0)}`, ` ${linkMark(0)}!`, `, ${linkMark(0)}`, ` ${linkMark(0)} ${linkMark(1)}`]) {
      for (const [slang, plain] of [...SAID_PLAINLY, ['this is good no cap', 'this is good seriously'], ['we clutch or kick', 'we win it or get kicked']] as const) {
        expect(spellOutAbbreviations(slang + tail), slang + tail).toBe(plain + tail);
      }
    }
  });

  it('is left alone where the words mean what they say', () => {
    for (const line of [
      'the chicken is cooked', 'the potatoes were cooked', 'let him cook dinner', 'he cooked for us', 'there is no cap on viewers',
      'put the cap back', 'he is mid', 'go mid lane', 'my screen is cracked', 'the camera is tilted', 'the fries are salty',
      'he washed the car', 'he is not washed', 'stop throwing stuff at him', 'that is not him', 'she slaps him', 'he got clapped on the back',
      'the lowkey guy in the back', 'he plays some lowkey music', 'the server has no cap', 'there was no cap',
      'he took the longest take', 'the chicken got cooked', 'dinner is getting cooked', 'he is throwing the game controller',
      'they took top so mid and bot are open', 'he put in crazy work', 'let me cook tonight', 'stop throwing, you will break it',
      "it's so hot take a break", 'the oven is hot take the food out', 'the steaks look good, they are cooked now', 'what was that light? it was fire',
      'the house is on fire', 'he was sick yesterday', 'keep it lowkey',
      // Each of these was changed by an earlier, wider rule.
      'there is literally no cap', 'there aint no cap', 'no cap needed', 'no cap required for this bottle', 'no cap was found', 'the bottle came with no cap',
      'we have no cap on this and no limit', 'they put it all cap', 'write it in all cap', "it's mid", 'this is mid', 'that one is mid', "it's just mid now", 'he is locked in', 'the door is locked in',
      'he is locked in his room', 'you cant touch grass', 'dont touch grass', "don't go touch grass", 'the ball did not touch grass',
      'this house is built different', 'these two are built different', 'careful that is fire', 'that is fire', 'the clip was fire and smoke',
      'he is washed and fed', 'he is washed now', 'he is so washed and clean', 'that was sick', 'this was so sick', 'stop throwing', 'stop throwing, bro is hurt', 'stop throwing the ball bro',
      "there's no cap", "it's no cap", 'put the lock in bro', 'turn the lock in dude', 'stop throwing the matches and pick up the lighter',
      'stop throwing my games, you will break the disc', 'stop throwing rounds',
      'i found no cap', 'no cap, no jacket', 'we are cooked and served', 'i was cracked at the edge', 'i was salty after the sea',
      'caught lacking the tools', 'she one tapped me on the shoulder', 'is it the clutch or kick start', 'he fumbled the bag of chips', 'the car is locked in the garage', 'he fell off the roof',
    ]) {
      expect(spellOutAbbreviations(line)).toBe(line);
    }
  });
});

describe('a line that spelling out would make too long', () => {
  it('goes as typed', () => {
    const wall = 'ngl '.repeat(190).trim();
    expect(spellOutAbbreviations(wall)).toBe(wall);
  });

  it('keeps "take" a verb after a win or a loss', () => {
    expect(spellOutAbbreviations('he took the L take a break')).toBe('he took the loss take a break');
  });
});

describe('spellOutForLanguage around names', () => {
  it('leaves names, hashtags and commands as typed', () => {
    expect(spellOutForLanguage('gg slk_99 !pqp @slk #slk', 'pt')).toBe('gg slk_99 !pqp @slk #slk');
  });
  it('reads Brazilian Portuguese too, and stays under what the worker takes', () => {
    expect(spellOutForLanguage('slk mano', 'pt-br')).toBe('voc\u00ea \u00e9 louco mano');
    const wall = 'pqp '.repeat(Math.floor(MAX_TEXT_LENGTH / 4)).trim();
    expect(spellOutForLanguage(wall, 'pt')).toBe(wall);
  });
});
