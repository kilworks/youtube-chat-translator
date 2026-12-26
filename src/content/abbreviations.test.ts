import { describe, expect, it } from 'vitest';
import { spellOutAbbreviations, spellOutForLanguage } from './abbreviations';
import { linkMark } from '~/shared/links';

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
    expect(spellOutAbbreviations('NGL that was a huge L')).toBe('not gonna lie that was a huge loss');
    expect(spellOutAbbreviations('lmk when he goes live')).toBe('let me know when he goes live');
    expect(spellOutAbbreviations('fresh frames')).toBe('fresh frames');
  });

  it('ignores words that only exist on Object.prototype', () => {
    expect(spellOutAbbreviations('constructor toString')).toBe('constructor toString');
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
    ['hes cooked fr', 'hes doomed for real'],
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
    ['lock in bro', 'focus bro'],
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
      'he is locked in his room', 'we need to lock in', 'you cant touch grass', 'dont touch grass', "don't go touch grass", 'the ball did not touch grass',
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
