import { describe, expect, it } from 'vitest';
import { linkMark } from '~/shared/links';
import { KeptWords } from './keptWords';

const kept = (setup: (k: KeptWords) => void, text: string, links: string[] = []) => {
  const k = new KeptWords();
  setup(k);
  return k.keep('chat', text, links);
};

describe('the name of someone seen in this chat, without its @', () => {
  it('is kept when it cannot be a word', () => {
    const out = kept((k) => { k.noteAuthor('chat', 'Bob_99'); k.noteAuthor('chat', 'xQc'); }, 'gg bob_99 and xQc, well played');
    expect(out.text).toBe(`gg ${linkMark(0)} and ${linkMark(1)}, well played`);
    expect(out.links).toEqual(['bob_99', 'xQc']);
  });

  it('is translated when it is a word, or typed as one', () => {
    for (const name of ['pepper', 'Gato', 'ok']) expect(kept((k) => k.noteAuthor('chat', name), `i like ${name.toLowerCase()} a lot`).links).toEqual([]);
    expect(kept((k) => k.noteAuthor('chat', 'xQc'), 'xqc is here').links).toEqual([]);
  });

  it('is no word in capitals, which shouted lines are full of', () => {
    expect(kept((k) => k.noteAuthor('chat', 'LMAO'), 'LMAO he fell off the map').links).toEqual([]);
    expect(kept((k) => k.noteAuthor('chat', 'WHAT'), 'WHAT ARE YOU DOING').links).toEqual([]);
    expect(kept((k) => k.noteAuthor('chat', 'KING_99'), 'gg KING_99').links).toEqual(['KING_99']);
  });

  it('is no number with its unit', () => {
    for (const name of ['3rd', '100k', '10min']) expect(kept((k) => k.noteAuthor('chat', name), `the ${name} one`).links, name).toEqual([]);
  });

  it('is remembered whatever the case it was read in, and judged as typed in the line', () => {
    // The chat rows give the author in small letters: the shape is the one typed in the line.
    expect(kept((k) => k.noteAuthor('chat', 'bobthebuilder'), 'gg BobTheBuilder that was clean').links).toEqual(['BobTheBuilder']);
    expect(kept((k) => k.noteAuthor('chat', 'bobthebuilder'), 'gg bobthebuilder that was clean').links).toEqual([]);
    for (const name of ['3rd', '100k']) expect(kept((k) => k.noteAuthor('chat', name), `the ${name} one`).links, name).toEqual([]);
  });

  it('is no word spelled with digits, as in texting or Arabic in Latin letters', () => {
    for (const name of ['gr8', 'GR8', 'l8r', 'any1', '1v1', '4ever', '7abibi', '3arabi', 'Mar7aba', 'sa7', 'a77a', 'ma3lesh', 'raye7', 'arba3', 'no1', '4life', 'season2', 'level9']) {
      expect(kept((k) => k.noteAuthor('chat', name), `yo ${name} my friend`).links, name).toEqual([]);
    }
    for (const name of ['Zer0', 'Shadow7', 'Kevin7', 'Pixel1', 'bob99', 'darknight12345', 'gr8_bob', 'McGr8']) {
      expect(kept((k) => k.noteAuthor('chat', name), `yo ${name} my friend`).links, name).toEqual([name]);
    }
  });

  it('is kept glued to Japanese, Chinese, Korean or Thai', () => {
    expect(kept((k) => k.noteAuthor('chat', 'bob_99'), 'bob_99さんこんにちは').links).toEqual(['bob_99']);
    expect(kept((k) => k.noteAuthor('chat', 'bob_99'), '안녕bob_99').links).toEqual(['bob_99']);
  });

  it('is someone of this chat only', () => {
    const k = new KeptWords();
    k.noteAuthor('one', 'Bob_99');
    expect(k.keep('two', 'gg Bob_99', []).links).toEqual([]);
  });

  it('takes the next mark after the links, and the same one twice', () => {
    const out = kept((k) => k.noteAuthor('chat', 'Zer0'), `see ${linkMark(0)} Zer0 zer0`, ['x.com/a']);
    expect(out.text).toBe(`see ${linkMark(0)} ${linkMark(1)} ${linkMark(2)}`);
    expect(out.links).toEqual(['x.com/a', 'Zer0', 'zer0']);
  });

  it('leaves the letters of a mark alone', () => {
    expect(kept((k) => k.noteAuthor('chat', 'KTURLC'), `see ${linkMark(0)}`, ['x.com/a']).text).toBe(`see ${linkMark(0)}`);
  });
});

describe('the name of the game being played', () => {
  it('is kept with its capitals when it has several words, and in any case with a digit or a sign', () => {
    const out = kept((k) => k.setGame('chat', 'Among Us'), 'who wants to play Among Us later');
    expect(out.text).toBe(`who wants to play ${linkMark(0)} later`);
    expect(out.links).toEqual(['Among Us']);
    expect(kept((k) => k.setGame('chat', 'Among Us'), 'there is a traitor among us').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'It Takes Two'), 'honestly it takes two hours').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'Counter-Strike 2'), 'counter-strike 2 tonight').links).toEqual(['counter-strike 2']);
  });

  it('is a title of ordinary words only with its capitals, an apostrophe or a number notwithstanding', () => {
    expect(kept((k) => k.setGame('chat', "Don't Starve"), "don't starve yourself").links).toEqual([]);
    expect(kept((k) => k.setGame('chat', '7 Days to Die'), 'he has 7 days to die').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', '7 Days to Die'), 'back to 7 Days to Die').links).toEqual(['7 Days to Die']);
  });

  it('is one word kept only inside its sentence, after a full stop or a link too', () => {
    const game = (k: KeptWords) => k.setGame('chat', 'Control');
    expect(kept(game, 'nice. Control the left side').links).toEqual([]);
    expect(kept(game, `${linkMark(0)} Control yourself`, ['x.com/a']).links).toEqual(['x.com/a']);
    expect(kept(game, 'I replay Control every year').links).toEqual(['Control']);
  });

  it('is the game of this chat only', () => {
    const k = new KeptWords();
    k.setGame('one', 'Among Us');
    expect(k.keep('two', 'play Among Us', []).links).toEqual([]);
  });

  it('is kept as one plain word only with its capital, inside the sentence', () => {
    const game = (k: KeptWords) => k.setGame('chat', 'Rust');
    expect(kept(game, 'I love Rust so much').links).toEqual(['Rust']);
    expect(kept(game, 'the rust on my car').links).toEqual([]);
    expect(kept(game, 'Rust is hard').links).toEqual([]);
  });

  it('is kept glued to Japanese, Chinese, Korean or Thai', () => {
    expect(kept((k) => k.setGame('chat', 'Among Us'), '今日はAmong Usをやる').links).toEqual(['Among Us']);
    expect(kept((k) => k.setGame('chat', 'Control'), '今日はControlをやる').links).toEqual(['Control']);
  });

  it('is no plain word in a line of capitals, nor in a line where other nouns have theirs', () => {
    expect(kept((k) => k.setGame('chat', 'UNO'), 'NO ME QUEDA NI UNO').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'Control'), 'ich hab heute Control mit Freunden gespielt').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'UNO'), 'who wants UNO later').links).toEqual(['UNO']);
  });

  it('is no game for a category of words', () => {
    expect(kept((k) => k.setGame('chat', 'Just Chatting'), 'just chatting today').links).toEqual([]);
    expect(kept((k) => k.setGame('chat', 'DJs'), 'the djs tonight are great').links).toEqual([]);
  });
});

describe('a name with its number at the end', () => {
  it('is a word opening its sentence when its owner writes it small', () => {
    for (const name of ['season2', 'raye7', 'level9']) {
      const typed = name[0]!.toUpperCase() + name.slice(1);
      expect(kept((k) => k.noteAuthor('chat', name), `${typed} is out`).links, name).toEqual([]);
    }
    const german = kept((k) => { k.setGame('chat', 'Rust'); k.noteAuthor('chat', 'season2'); }, 'in der Season2 ist viel Rust');
    expect(german.links).toEqual([]);
    const console5 = kept((k) => { k.setGame('chat', 'Rust'); k.noteAuthor('chat', 'PS5'); }, 'auf der Ps5 ist Rust');
    expect(console5.links).toEqual([]);
  });

  it('says nothing of the capitals of its sentence', () => {
    for (const name of ['Kevin7', 'Leo7']) {
      const out = kept((k) => { k.setGame('chat', 'Rust'); k.noteAuthor('chat', name); }, `i think ${name} plays Rust better`);
      expect(out.links, name).toContain('Rust');
    }
  });
});

describe('a name typed without its capitals', () => {
  it.each([
    ['BlueMoon', 'is bluemoon cheating', ['bluemoon']],
    ['BlueMoon', "that was bluemoon's idea", ['bluemoon']],
    ['NightMare', 'what a nightmare', []],
    ['HeadShot', 'nice headshot', []],
    ['SunDay', 'see you sunday', []],
    ['bluemoon', 'a bluemoon tonight', []],
    ['NoThing', 'there is nothing to do', []],
    ['HowEver', 'however you want', []],
    ['BeAuTiFuL', 'so beautiful', []],
    ['BonJour', 'bonjour tout le monde', []],
    ['PinkFlower', 'pinkflower told me that', ['pinkflower']],
    ['WildCard', 'the wildcard is here', []],
    ['MemberShip', 'buy a membership', []],
    ['WareHouse', 'in the warehouse', []],
    ['LeaderShip', 'bad leadership', []],
    ['OverPower', 'they overpower us', []],
    ['EveryThing', 'everything is fine', []],
    ['MoonLight', 'in the moonlight', []],
    ['HoneyComb', 'i love honeycomb cereal', []],
    ['MatchMaking', 'the matchmaking is broken', []],
    ['GateKeeping', 'stop gatekeeping please', []],
    // The endings of a word: any first half takes one.
    ['ThinKing', 'what are you thinking', []],
    ['SwimMing', 'swimming is fun', []],
    ['HopeFully', 'hopefully he wins', []],
    ['FormAlly', 'he was formally invited', []],
    ['KindNess', 'such kindness', []],
    ['AcceptAble', 'that is acceptable', []],
    ['AdapTation', 'a good adaptation', []],
    // One half of many words, in the plural too.
    ['WildCards', 'two wildcards left', []],
    ['NightMares', 'it gives me nightmares', []],
    ['HandCuffs', 'put the handcuffs on', []],
    ['ThemSelves', 'they did it themselves', []],
    ['DrumStick', 'he lost a drumstick', []],
    // Two words that make none are still a name, one in -ing too.
    ['DarkKing', 'darkking told me that', ['darkking']],
    ['LionKing', 'lionking told me that', ['lionking']],
    ['SilverKings', 'the silverkings won', ['silverkings']],
    ['LostViking', 'is lostviking live', ['lostviking']],
    ['NightWing', 'gg nightwing', ['nightwing']],
    ['DarkNation', 'is darknation live', ['darknation']],
    ['CrazySally', 'crazysally is right', ['crazysally']],
    ['MoonRing', 'moonring is here', ['moonring']],
    ['GhostTail', 'ghosttail is here', ['ghosttail']],
    ['TimeLord', 'timelord is here', ['timelord']],
    ['DestiNation', 'what a destination', []],
    ['NetworKing', 'networking matters', []],
    ['RethinKing', 'i am rethinking it', []],
    ['SpeaKing', 'he is speaking', []],
    ['CondemNation', 'such condemnation', []],
    ['BlueKing', 'blueking is here', ['blueking']],
    ['DragonKing', 'dragonking is here', ['dragonking']],
    ['FireWing', 'gg firewing', ['firewing']],
    ['FireNation', 'is firenation live', ['firenation']],
    ['SoulTrap', 'soultrap is here', ['soultrap']],
    ['PsychoQueen', 'psychoqueen is here', ['psychoqueen']],
    ['TraffiCking', 'they caught him trafficking', []],
    ['ShadowHunter', 'shadowhunter wins again', ['shadowhunter']],
  ])('of %s in "%s"', (name, line, links) => {
    expect(kept((k) => k.noteAuthor('chat', name), line).links).toEqual(links);
  });
});

describe('a game typed without its capitals', () => {
  it.each([
    ['Path of Exile', 'path of exile is better than diablo', ['path of exile']],
    ['Path of Exile 2', 'is path of exile dead', ['path of exile']],
    ['Path of Exile 2', 'path of exile 2 is out', ['path of exile 2']],
    ['Dead by Daylight', 'dead by daylight is fun', ['dead by daylight']],
    ['Call of Duty: Warzone', 'i miss the old Call of Duty', ['Call of Duty']],
    ['The Legend of Zelda: Tears of the Kingdom', 'i finished tears of the kingdom', ['tears of the kingdom']],
    ['Black Desert', 'black desert is fun', ['black desert']],
    ['Counter-Strike 2', 'i miss counter-strike', ['counter-strike']],
    ['Football Manager 2024', 'he is a football manager', []],
    ['Football Manager 2024', 'i play Football Manager daily', ['Football Manager']],
    ['Football Manager 2024', 'football manager 2024 is out', ['football manager 2024']],
    ['World War 3', 'my grandfather in the world war', []],
    ['World War 3', 'this will start world war 3', []],
    ['World War 3', 'i play World War 3', ['World War 3']],
    ['Watch Dogs 2', 'they watch dogs all day', []],
    ['Medal of Honor', 'he got a medal of honor', []],
    ['Medal of Honor', 'i replay Medal of Honor', ['Medal of Honor']],
    ['Overwatch 2', 'they ruined Overwatch again', ['Overwatch']],
    ['The Last of Us', 'the last of us to leave', []],
    ['We Were Here', 'we were here before', []],
    ['Ready or Not', 'ready or not here i come', []],
    ['The Forest', 'he ran into the forest', []],
    ['Gone Home', 'he has gone home already', []],
    ['Gone Home', 'i finished Gone Home', ['Gone Home']],
    ['A Way Out', 'we need a way out of this mess', []],
    ['Hello Neighbor', 'hello neighbor how are you', []],
    ['Watch Dogs', 'i watch dogs all day', []],
    ['Medal of Honor: Above and Beyond', 'he went above and beyond for us', []],
    ['Friday the 13th: The Game', 'friday the 13th is bad luck', []],
    ['Left 4 Dead 2', 'i miss left 4 dead', ['left 4 dead']],
    ['Far Cry 6', 'Far Cry was better', ['Far Cry']],
    ['Dress to Impress', 'dress to impress tonight', []],
    ['Content Warning', 'you need a content warning', []],
    ['Risk of Rain 2', "there's a risk of rain tomorrow", []],
    ['The Long Drive', 'tired after the long drive home', []],
    ['Dead or Alive 6', 'wanted dead or alive', []],
    ['Human: Fall Flat', 'his jokes fall flat', []],
    ['Life is Strange: True Colors', 'he showed his true colors', []],
    ['Board Games', 'i love board games', []],
    ['Watch Parties', 'i like Watch Parties here', []],
    ["Let's Sing 2024", "let's sing together", []],
    ['Hunt: Showdown 1896', 'i play Hunt every day', ['Hunt']],
    ['Halo: Reach', 'i like Halo and Reach', ['Halo', 'Reach']],
    ['Skyrim: Special Edition', 'a special edition of the show', []],
  ])('of the game %s in "%s"', (title, line, links) => {
    expect(kept((k) => k.setGame('chat', title), line).links).toEqual(links);
  });
});
