import { EXT_NAME } from '~/shared/constants';
import { describe, expect, it } from 'vitest';
import { linkMark } from '~/shared/links';
import { spellOutAbbreviations } from './abbreviations';
import { rules } from './englishInContext';

const read = (cases: readonly (readonly [string, string])[]): void => {
  it.each(cases)('%s', (typed, plain) => {
    expect(spellOutAbbreviations(typed)).toBe(plain);
  });
};
const asTyped = (lines: readonly string[]): void => {
  it.each(lines)('%s goes as typed', (line) => {
    expect(spellOutAbbreviations(line)).toBe(line);
  });
};

/** On YouTube a sub follows the channel, elsewhere it is paid for. */
const COUNTED = EXT_NAME.includes('YouTube') ? 'subscribers' : 'subscriptions';

describe('short forms that the rest of the line settles', () => {
  read([
    ['alr i am here', 'alright i am here'], ['mb i missed it', 'my mistake, i missed it'], ['one more game rq', 'one more game real quick'],
    ['nt bro', 'nice try bro'], ['gm chat', 'good morning, everyone'], ['lfg', "let's fucking go"], ['b4 the game', 'before the game'],
    ['no1 cares', 'no one cares'], ['ion know what he said', "I don't know what he said"], ['i stg he is lying', 'I swear he is lying'],
    ['wtf is this', 'what the fuck is this'], ['cu tomorrow', 'see you tomorrow'], ['is that your acc', 'is that your account'],
    ['i fw this song', 'i like this song'], ['ts pmo', 'this pisses me off'], ['wb bro', 'welcome back bro'],
    ['i am tired atm', 'i am tired right now'], ['otw home', 'on the way home'], ['this is sus', 'this is suspicious'],
    ['are you afk', 'are you AFK'], ['get in vc', 'get in voice chat'], ['show ure cat', 'show your cat'], ['l8r chat', 'see you later, everyone'], ['WW SUBS', 'awesome subscriptions'], ['alr broke it', 'already broke it'], ['any1 here', 'anyone here'],
  ]);
  asTyped(['500 mb left', 'it is 5 kms away', 'kms', 'lfg for ranked', 'he rq again', 'where is the atm', 'watch this g2g tip', 'sum went wrong', 'jkkk', 'nice gz']);

  // Lines of another language that the detector takes for English.
  asTyped(['depois vc fica em vice city mano', 'tnn toli toli', 'ww best of sur la chaine']);
  read([['w gta vie city jezdzilem lepszymi furami trzeba bylo miec pliki kuzyn', 'win gta vie city jezdzilem lepszymi furami trzeba bylo miec pliki kuzyn'], ['join the vc', 'join the voice chat'], ['how is vc in your elo', 'how is voice chat in your elo'], ['W mentality!!!', 'awesome mentality!!!']]);

  it('are read with the last letter held down', () => {
    expect(spellOutAbbreviations('idgaff what he says')).toBe("I don't give a fuck what he says");
    expect(spellOutAbbreviations('frrr he is right')).toBe('for real he is right');
    for (const line of ['tysmmm bro', 'tysmm bro']) expect(spellOutAbbreviations(line)).toBe('thank you so much bro');
    expect(spellOutAbbreviations('what are you doing rnnn')).toBe('what are you doing right now');
    for (const line of ['smm panel', 'the rnn model', 'a gnn paper', 'open npp', 'the RNN model']) expect(spellOutAbbreviations(line)).toBe(line);
    for (const line of ['suss him out', 'a gaff in the chat', 'solo vcc wins', 'WWWW']) expect(spellOutAbbreviations(line)).toBe(line);
  });
});

it('starts a line after the name it answers', () => {
  const name = linkMark(0);
  for (const [typed, plain] of [['bet', 'got it'], ['based', 'well said'], ['W stream', 'awesome stream'], ['stg he is lying', 'I swear he is lying'], ['clip that', 'make a clip of that']])
    expect(spellOutAbbreviations(`${name} ${typed}`)).toBe(`${name} ${plain}`);
});

describe('the same letters in their ordinary sense', () => {
  asTyped([
    'nice mod bro', 'which mod bro', 'he is no1', 'he is more gifted', 'i watched the dub', 'i like sub and i hate the dub', 'we saw 3 bands', 'the lid will pop off',
    'w key is broken', 'w keys only', 'money from atm', 'where is atm', 'i got probs bro', 'too many probs', 'stg server is down', 'on stg', 'go to b4 now', 'how many miles to kms', 'convert miles to kms', 'up to kms', 'the stream just timed out', 'my internet is timed out', 'the server got timed out',
    'i sold my game for 20 bucks', 'UNC won the game', 'UNC vs Duke tonight', 'the game is crashing out', 'im gonna crash out on the couch', 'they sus someone', 'WW rizz',
    'my g key is broken', 'no shot on target', 'he got timed out by the server', 'smoked him a brisket', 'shi tzu', 'bs degree', 'nashville tn', 'the crash out there', 'ts file',
  ]);
  read([
    ['alr done', 'already done'], ['yeah alr seen it', 'yeah already seen it'], ['i will take the L', 'i will accept defeat'], ['mod me pls', 'make me a moderator pls'],
    ['whats ure name', 'whats your name'], ['ure stream is great', 'your stream is great'], ['ure so good', "you're so good"], ['ure 6k or below', "you're 6k or below"], ['i want to kms', 'i want to kill myself'],
    ['go give him a follow', 'go follow him'], ['cba bro', 'too lazy bro'], ['cba anymore', 'too lazy'], ['cba to play', 'too lazy to play'],
    ['stop malding', 'stop getting furious'], ['he started malding', 'he started getting furious'], ['he is malding', 'he is fuming'],
    ['mods let me chat', 'mods let me chat'], ['please let him chat', 'please let him chat'], ['it happened again chat', 'it happened again, everyone'],
    ['what does ngl mean', 'what does ngl mean'], ['whats tbh', 'whats tbh'], ['ngl means not gonna lie', 'ngl means not gonna lie'], ['what does he mean ngl', 'what does he mean honestly'],
    ["i'm cba with this", "I can't deal with this"], ['im so cba with this game', "I so can't deal with this game"], ['i cba with this', "I can't deal with this"], ['i really cba with him', "I really can't deal with him"],
    ['he just got timed out', 'he just got temporarily banned'], ['my old unc', 'my old old man'],
    ['he is about to pop off', 'he is about to do amazingly well'], ['stg he is lying', 'I swear he is lying'],
  ]);
});

describe('subscriptions', () => {
  read([
    ['tysm for the sub', 'thank you so much for the subscription'], ['ty for the 5 gifted', 'thank you for the 5 gifted subscriptions'],
    ['thanks for the gifted subs', 'thanks for the gifted subscriptions'], ['gift me a sub', 'gift me a subscription'],
    ['whats the sub goal', 'whats the subscription goal'], ['sub count is wrong', 'subscriber count is wrong'], ['i just subbed', 'i just subscribed'],
    ['tier 2 sub', 'tier 2 subscription'], ['use your prime sub', 'use your Prime subscription'], ['put chat on sub only', 'put chat on subscribers-only mode'],
  ]);
  asTyped(['sub or dub', 'is there an eng sub', 'sub him in for the second half', 'i ate a sub from subway', 'he is a gifted player', 'sub 50 seconds', '!sub', '@sub hello']);
});

describe('the words of a live stream', () => {
  read([
    ['thanks for the raid', 'thanks for the RAID'], ['thanks for the follow', 'thanks for following'], ['mods ban him', 'mods ban him from the chat'],
    ['mod this guy', 'make this guy a moderator'], ['timeout this dude', 'temporarily ban this dude'], ['i am lurking', 'i am watching without chatting'],
    ['thanks for the lurk', 'thanks for watching without chatting'], ['enjoy the lurk', 'enjoy watching without chatting'], ['have a good lurk', 'enjoy watching without chatting'],
    ['give a follow to my friend', 'follow my friend'], ['drop a follow', 'follow the channel'], ['drop a follow to get notifications', 'follow the channel to get notifications'],
    ['clip that', 'make a clip of that'], ['are drops on', 'are the DROPS enabled'],
  ]);
  asTyped(['we did the raid boss', 'i modded my game', '!clip that', 'he drops the ball', 'two bits of advice']);
});

describe('slang in full words, where the line shows the chat sense', () => {
  read([
    ['W stream', 'awesome stream'], ['bet', 'got it'], ['aight bet', 'alright, got it'], ['say less', 'got it'], ['based', 'well said'], ['facts', 'so true'], ['no shot', 'no way'],
    ['on god he is good', 'I swear he is good'], ['be fr', 'be serious'], ['lmao im dead', "lmao I'm dying of laughter"],
    ["that's wild", "that's crazy"], ['he took the L', 'he lost'], ['this game is ass', 'this game is terrible'], ['that looks bussin', 'that looks amazing'],
    ['he got drip', 'he got style'], ['he rizzed her up', 'he charmed her'], ['this show is peak', 'this show is amazing'], ['that song goes hard', 'that song is amazing'],
    ['stop yapping', 'stop talking nonstop'], ['he is crashing out', 'he is having a tantrum'], ['you are coping', 'you are in denial'],
    ['bro is tweaking', 'bro is acting crazy'], ['he is flexing on us', 'he is showing off to us'], ['he got mogged', 'he got outclassed'],
    ['he threw the game', 'he lost the game'], ['stop griefing', 'stop sabotaging the game'],
    ['this is his smurf', 'this is his secondary account'], ['he is a smurf', 'he is playing on a low-rank account'], ["that's a dub", "that's a win"], ['my parlay died', 'my combined bet died'],
    ['he dipped', 'he left'], ['thanks my g', 'thanks my friend'],
  ]);
  asTyped([
    'I bet 5 bucks', 'a baseball cap', 'based on a true story', 'these are the facts', 'he has no shot at winning', 'you should trust on god alone',
    'im dead in the game', 'caught in 4k', 'they should ff', 'he has rizz', 'a wild animal', 'i love your ass', 'the drip of the tap', 'the peak of the mountain', 'he goes hard on the brakes',
    'the car crashed out of the race', 'how are you coping with it', 'i am tweaking my settings', 'the backseat of the car', 'he threw the ball', 'the clutch pedal',
    'the smurf movie', 'he smoked a cigarette', 'he dipped his fries', 'my g string broke', 'stop you will piss off the boss', 'the gas is expensive',
  ]);
});

describe('what a second reader of 200 lines sent back', () => {
  // "great" came back as the size: "WW APE" as "grand singe", "W crash" as "grand accident". A name keeps its place.
  read([
    ['W crash', 'awesome crash'], ['WW APE', 'awesome APE'], ['w mods', 'awesome moderators'], ['W mods and chat', 'awesome mods and chat'],
    ['WW gifted', 'awesome gift subscriptions'], ['W 5 gifted', 'awesome, 5 gifted subscriptions'],
    ['W VICE CITY', 'Vice City is awesome'], ['w vice city', 'Vice City is awesome'], ['W Marcus', 'Marcus is awesome'], ['WW Marcus!!', 'Marcus is awesome!!'], ['W Uncle Sam', 'Uncle Sam is awesome'],
    ['W Subs', 'awesome subscriptions'], ['W Mods', 'awesome moderators'], ['W Marcus for the trucks', 'awesome Marcus for the trucks'],
  ]);
  asTyped(['W Key', 'ww wasnt there', 'www thought we lost', 'WW dis that shit']);
  // A sentence of its own after the verdict, and the verdict said again.
  read([
    ['WWW love you mia', 'awesome, love you mia'], ['WWWW HAPPY BIRTHDAY', 'awesome, HAPPY BIRTHDAY'], ['ww thank you', 'awesome, thank you'], ['WW not bad', 'awesome, not bad'],
    ['WW mom WW dad', 'awesome mom, awesome dad'], ['WW gaben WW', 'awesome gaben'], ['WWW stream WWW!', 'awesome stream!'],
  ]);

  // Vice City, and the cash machine: capitals in a line that has small letters.
  asTyped(['cant wait for him to be mayor of VC', 'i am at 48% in VC', 'VC was the best one', 'dont forget ATM', 'put it in a buckme ATM', 'he is at my ATM now', 'mayor of vc']);
  read([['get in vc', 'get in voice chat'], ['what is he doing atm', 'what is he doing right now']]);

  read([
    ['leave the stream dumb ahh', 'leave the stream stupid'], ['shut up smd', 'shut up suck my dick'], ['SMD', 'suck my dick'],
    ['most probs think you robbed it', 'most probably think you robbed it'],
    ['ts ass', 'this is terrible'], ['thanks for the sub at 3 am', 'thanks for the subscription at 3 am'],
  ]);
  asTyped(['my SMD order arrived', 'an smd resistor', 'the popcorn is still salty', 'we got a sub at school', 'got a sub in class today', 'the sub teacher']);

  it('reads the verdict beside a name or a link', () => {
    const name = linkMark(0);
    for (const [typed, plain] of [['WW mom WW dad', 'awesome mom, awesome dad'], ['WW stream WW', 'awesome stream']])
      expect(spellOutAbbreviations(`${name} ${typed}`)).toBe(`${name} ${plain}`);
    expect(spellOutAbbreviations(`W Marcus ${name}`)).toBe(`Marcus is awesome ${name}`);
  });
  asTyped(['WW I love WW games', 'WW he did it WW', 'mayor of vc', 'the fries are still salty', 'it is still salty']);
  read([
    ['get out of vc', 'get out of voice chat'], ['W craft and WW build', 'awesome craft and WW build'],
    ['thanks for the sub at work', 'thanks for the subscription at work'], ['got gifted a sub at school lol', 'got gifted a subscription at school lol'], ['W game with Marcus', 'awesome game with Marcus'],
    ['W happy hour', 'awesome happy hour'], ['W happy birthday', 'awesome, happy birthday'],
    ['are you a smurf', 'are you playing on a low-rank account'], ['he is not a smurf', 'he is not playing on a low-rank account'], ['hes a smurf', 'hes playing on a low-rank account'],
  ]);
  it.each(['W You', 'W He', 'W Today', 'W Yapping'])('%s names nobody', (line) => {
    expect(spellOutAbbreviations(line)).not.toContain('is awesome');
  });

  // In capitals it is Vice City until the line speaks of voices, a team or a match.
  read([
    ['my team doesnt join VC', 'my team doesnt join voice chat'], ['they can still listen in VC', 'they can still listen in voice chat'], ['he is laughing at you in the VC', 'he is laughing at you in the voice chat'],
    ['if you arent using VC you are toxic', 'if you arent using voice chat you are toxic'], ['do people even talk on VC', 'do people even talk on voice chat'], ['does LoL have VC', 'does LoL have voice chat'],
    ['W get the merchant', 'awesome, get the merchant'], ['WW TRUE', 'so true'], ['W them', 'awesome them'],
  ]);
  asTyped(['first mission in VC', 'dash in and out in GTA VC', 'they talk to the police in VC', 'you can sell cars when you get to VC', 'just another day in VC', 'VC here we come!', 'the VC map is huge']);

  asTyped([
    'the VC soundtrack is the best', 'i grew up with VC', 'i have VC on ps2', 'everyone talks about VC but San Andreas is better', 'the voices of the actors in VC were great',
    'most probs are fixed now', 'most probs come from the server',
  ]);
  it.each(['W get items first', 'w get there fast', 'w him and his brother', 'w her all night'])('%s praises nobody', (line) => {
    expect(spellOutAbbreviations(line)).not.toContain('awesome');
  });
});

describe('W, and the new words', () => {
  it.each([
    ["when i'm w my mom", "when i'm with my mom"], ['off to a good start w the team', 'off to a good start with the team'],
    ['playing w you is fun', 'playing with you is fun'], ['got the w', 'got the win'], ['that was a big w bro', 'that was a big win bro'],
    ['w w w', 'win win win'], ['put w in the chat', 'put win in the chat'], ['another W for us', 'another win for us'], ['that is an L', 'that is a loss'],
    ['take the l', 'accept defeat'], ['that was fun, w', 'that was fun, win'],
    ['w or l chat?', 'win or loss chat?'], ['ight im out', 'alright im out'], ['srsly bro', 'seriously bro'], ['ight bet', 'alright, got it'], ['that was w content', 'that was win content'], ['that’s wild asf', 'that’s so damn crazy'], ['actual w i told you', 'actual win i told you'], ['oh yeah this a def w', 'oh yeah this a def win'], ['l or w', 'loss or win'], ['huge w my guy', 'huge win my guy'], ['easy w that was clean', 'easy win that was clean'],
    ['congrats on the W', 'congrats on the win'], ['he left with the W', 'he left with the win'], ['huge W after that fight', 'huge win after that fight'],
    ['this is so fucking funny af', 'this is so damn funny'],
  ])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
  it.each([
    'use w to farm', 'his w is toxic', 'start w on lee sin', 'u max w first', 'q then w', 'flank w q', 'a l w a y s here', 'b u t t h o l e', 'size m to l',
    'use your W on yourself', 'u have to max W', 'the W range is short', 'get closer then use W', 'keep pressing W', 'read your W', 'If you W first', 'his W also gives speed', 'save W for later',
  ])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
});

describe('what the review of the third pass found', () => {
  it.each([
    'is js dead', 'the backend is js heavy', 'switch to JS instead', 'everything is JS now', 'not funny af', 'too slow af',
    'he was locked in and couldnt get out', 'help im locked in', 'which champ did he lock in', 'click lock in', 'there is a goat in the yard', 'a politician like that gets my goat', 'he is milking my goat', 'this goat is going to lose', 'they want me to kill this goat', 'the pet is a goat', 'let me out, im locked in', 'they are locked in',
  ])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
  it.each([
    ['it was as cold as fuck', 'it was so damn cold'], ['thank you W mods', 'thank you win mods'], ['he got his W', 'he got his win'], ['second W of the day', 'second win of the day'],
    ['good w', 'good win'], ['bro w', 'bro win'], ['thats w', 'thats win'], ['first w of the day', 'first win of the day'], ['bro l', 'bro loss'], ['thats l', 'thats loss'], ['deserved l', 'deserved loss'],
    ['what a goat', 'what a legend'], ['he is such a goat', 'he is such a legend'], ['she is a goat', 'she is a legend'],
    ['he won ig: lmao', 'he won I guess: lmao'], ['the problem ig is the lag', 'the problem I guess is the lag'], ['they ig live together', 'they I guess live together'],
    ['i was w my mom', 'i was with my mom'], ['he is w her', 'he is with her'], ['come chat w me', 'come chat with me'], ['hes so locked in today', 'hes so focused today'], ['thanks my goat', 'thanks my idol'], ['chat is locked in', 'chat is focused'],
  ])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

describe('JavaScript', () => {
  it.each(['is js better than python', 'i switched to js and react', 'he is js dev'])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
});

describe('Instagram, not a guess', () => {
  it.each(['please link ig', 'my twitter & ig', 'ig: somebody', 'the new ig update', 'ig story is up', 'send me ur stuff in ig live'])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
  it.each([['time to go live ig', 'time to go live I guess'], ['its fine ig :/', 'its fine I guess :/'], ['he is new ig', 'he is new I guess'], ['count me in ig', 'count me in I guess'], ['ok im in, ig', 'ok im in, I guess']])(
    'still guesses in %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

describe('what 500 judged lines still got wrong', () => {
  read([
    // "as fuck" came back as "comme de la merde", "af" as nothing at all.
    ['this game is hard af', 'this game is so damn hard'], ['it was cold as fuck', 'it was so damn cold'], ['funny asf', 'so damn funny'], ['he is so slow as fk lol', 'he is so damn slow lol'],
    ['my goat', 'my idol'], ['he is the GOAT', 'he is the best of all time'], ['ur a goat', 'ur a legend'],
    ['lock in', 'stay focused'], ['we need to lock in', 'we need to stay focused'], ['mods lock in pls', 'mods stay focused pls'], ['hes really locked in', 'hes really focused'], ['unc was locked in', 'old man was focused'],
    ['y r u watching this', 'why are you watching this'], ['y u angry', 'why are you angry'],
    ['ik he is bad', 'I know he is bad'], ['yeah ik lol', 'yeah I know lol'], ['but ik u can do it', 'but I know u can do it'],
    ['i js got here', 'i just got here'], ['js go to the bank', 'just go to the bank'],
    ['she is sus', 'she is shady'], ['this guy is sus', 'this guy is shady'], ['u look sus', 'u look shady'],
    ['yw bro', "you're welcome bro"], ['type shit', 'exactly'], ['how in tf do you know', 'how the fuck do you know'], ['what in tf', 'what the fuck'],
  ]);
  asTyped([
    'the goats are eating', 'i play goat simulator', ':goat: this guy', 'request a clip of a screaming goat', 'play the goat screaming', 'the screaming goat again', 'a goat on the hill', 'as fuck', 'the af button on the camera', 'lock in draven', 'time to lock in Garen', 'put the lock in', 'he is locked in his room',
    'x or y are you dumb', 'js is a bad language', 'i write js code', 'ik ben hier', 'monty python type shit',
  ]);
});
describe('an ordinary sentence stays as it is typed', () => {
  it.each([
    'we should lower its gas and electricity bills', "how on god's green earth did he win that", 'i sold my game', 'my car has no backseat', 'i smoked them for 12 hours',
    'my fortnite just timed out', 'coach calls a 30 second timeout', 'the market has dipped', 'i was never a fan of the dub', 'they parlay it into money', 'he abandoned himself to grief',
    'smd is hard to solder', 'is that smd or through hole', 'rob one atm', 'i need atm', 'using VC mods in the game',
    // The same causes, elsewhere: a hyphen or an apostrophe goes on with the word.
    'exports to sub-Saharan Africa', 'took the L-plate off the car', 'how can i find my G-spot', 'he is an ass-licking coward', 'the dog stopped in mid-yap', 'a multi-drug sub-species',
    'he relies on God.', 'the dog is yapping', 'the yapping puppy next door', 'how are you coping?', 'he looked at his hands, flexing them', 'she was flexing her muscles',
    'something might be lurking nearby', 'the monster got roasted and killed', 'they dipped and raised their oars', 'he clutched it', 'it was crazy work', 'the disease was mental',
    'he hasnt made a single free throw this game', 'take the drops', 'he will slice the cheese for the subs', 'W repeated the same mistakes', 'W marked bills',
    'the meal that he’s cooked', 'they were really salty', 'she milked a goat', 'the goat pushed the gate', 'we drink goat milk', 'the goat is in the garden',
    'i got two Bs this semester', 'the synthesis of ATP', "I'm an RN", 'JK Rowling wrote it', 'soldering SMT components', 'my doctor is Tom Jackson, NP', 'the symbol Fr', 'Fr. Mulligan was there',
    'published in SM', 'i always got Fs in maths', 'what does "iirc" mean', 'the letters q, w and x', 'a, b, k, l, m', 'is the letter W upside down', 'do you see the L with the line through it', 'is M an upside-down W', 'French magazine L’Express wrote', 'go to goated.com now', 'see ngl.example.com', '@goated hello', '!goated', 'that is good :fr: yes', 'what does "goated" mean', 'add yapping_pro please', 'the amount or sum placed there', 'a CC BY 2.0 FR license', 'he sold this game', 'he lost 3 bands', 'the fries are still salty',
    'he was yapping from the yard', 'the terrier gave one yap', 'the island of Yap', 'the glue goes hard overnight', 'grab the rope and run it back to the start', 'my g clamp slipped', 'my g looks like a q',
    'he is still griefing over his old dog', 'they were gooning around', 'the frame is made to flex', 'the floor was vibing with the pump', 'he had to crash out by the loading dock',
    'the parlay with the enemy failed', 'i timed out', 'he timed out in the lobby', 'my father was relying on God', 'he turned his back on God', 'a wall of tuff stone', 'this tuff is volcanic', 'open brb.zip first', 'sup up',
  ])('%s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
  it.each([
    ['smd bro', 'suck my dick bro'], ['they can smd', 'they can suck my dick'], ['i am tired atm', 'i am tired right now'], ['he got timed out', 'he got temporarily banned'], ['stop yapping bro', 'stop talking nonstop bro'],
    ['on god he is good', 'I swear he is good'], ['ur coping', 'ur in denial'], ['he just dipped', 'he just left'], ['another big dub', 'another big win'], ['claim the kick drops', 'claim the kick DROPS'],
    ['he is the goat', 'he is the best of all time'], ['you the goat', 'you the best of all time'], ['this song is gas', 'this song is amazing'], ['no backseating', 'no unsolicited advice'], ['my parlay lost', 'my combined bet lost'],
    ['stop the yap', 'stop the talk'], ['bro loves to yap', 'bro loves to talk'], ['he keeps yapping about it', 'he keeps talking nonstop about it'], ['run it back', 'do it again'], ['lets run it back chat', 'lets do it again, everyone'],
    ['thats a dub', 'thats a win'], ['why are you yapping', 'why are you talking nonstop'], ['quit yapping', 'quit talking nonstop'], ['yap yap yap', 'talk'],
    ['he is the goat of football', 'he is the best of football'], ['Fs bro', 'for sure bro'], ['Bs call', 'bullshit call'], ['@name Fr bro', '@name for real bro'],
    ['my friend got timed out', 'my friend got temporarily banned'], ['i have no mic atm', 'i have no mic right now'], ['dont throw the game', 'dont lose the game on purpose'],
    ['yo my g how are you', 'hey, my friend how are you'], ['just take the l', 'just accept defeat'], ['he is griefing', 'he is sabotaging the game'], ['stop griefing my team', 'stop sabotaging my team'],
    ['he is gonna crash out', 'he is gonna have a tantrum'], ['we are vibing', 'we are having a good time'], ["that's tuff", "that's awesome"], ['this goes hard', 'this is amazing'],
  ])('and %s is still read', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

describe('W the key, "with" and the win', () => {
  it.each([
    ["when i'm w my mom", "when i'm with my mom"], ['off to a good start w the team', 'off to a good start with the team'], ['i was w my mom', 'i was with my mom'], ['come chat w me', 'come chat with me'],
    ['got the w', 'got the win'], ['that was a big w bro', 'that was a big win bro'], ['huge w my guy', 'huge win my guy'], ['good w', 'good win'], ['w w w', 'win win win'], ['another W for us', 'another win for us'],
    ['w or l chat?', 'win or loss chat?'], ['congrats on the W', 'congrats on the win'], ['he got his W', 'he got his win'], ['bro l', 'bro loss'], ['ez w', 'ez win'], ['yeah w', 'yeah win'], ['im good w that', 'im good with that'], ['that was w content', 'that was win content'],
  ])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
  it.each([
    'use w to farm', 'his w is toxic', 'start w on lee sin', 'u max w first', 'q then w', 'flank w q', 'a l w a y s here', 'b u t t h o l e',
    'use your W on yourself', 'u have to max W', 'the W range is short', 'get closer then use W', 'read your W', 'If you W first', 'you can w him', 'he is going to w me', 'save w the whole fight', 'start w the jungle',
  ])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
});

describe('what the last reader of the second pass found', () => {
  it.each([
    'leave a follow up question', 'give me a follow up call tomorrow', 'he is crashing out of the tournament', 'they made 3 subs at half time', 'he scored from the fk', 'b4 is a good move', 'bishop b4 check',
    'UNC game tonight', 'Unc Knife', 'add brb_pro please', 'your acc is insane', 'no shot was fired during the robbery', 'i write everything in ts', 'ts error on line 5', 'no shot has been fired', 'he is not that funny af', "it isn't funny af", 'too damn hard af', 'crashing out at the quarter finals',
  ])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
  it.each([
    ['does a gifted sub count', 'does a gifted subscription count'], ['w ur mom', 'with ur mom'], ['W mom W dad', 'awesome mom, awesome dad'], ['the goat fr', 'the best of all time, for real'], ['gimme the w', 'gimme the win'],
    ['leave a follow', 'follow the channel'], ['he is crashing out over a game', 'he is having a tantrum over a game'], ['3 subs for you', `3 ${COUNTED} for you`], ['i need 100 subs', `i need 100 ${COUNTED}`], ['he gifted 100 subs', 'he gifted 100 subscriptions'], ['congrats on 500 subs', `congrats on 500 ${COUNTED}`],
    ['just for the kicks', `just for the ${EXT_NAME.startsWith('Kick') || EXT_NAME.startsWith('Twitch') ? 'KICKS' : 'kicks'}`], ['what the fk', 'what the fuck'], ['get in b4 he ends', 'get in before he ends'],
    ['unc is old', 'old man is old'], ['UNC IS OLD', 'old man IS OLD'], ['my acc got hacked', 'my account got hacked'], ['your acc is banned', 'your account is banned'], ['no shot he did that', 'no way he did that'],
    ['ts is crazy', 'this is crazy'], ['ts game is hard', 'this game is hard'], ['i hate ts', 'i hate this'],
    ['going to see him brb', 'going to see him, be right back'], ['ill brb', 'ill be right back'], ['brb guys', 'be right back guys'], ['food is here, brb', 'food is here, be right back'], ['i will brb', 'i will be right back'], ['unc knife', 'old man knife'],
    ['ts sucks', 'this sucks'], ['ts hard', 'this hard'], ['b4 school', 'before school'], ['right b4 lunch', 'right before lunch'], ['b4 him', 'before him'], ['my acc was stolen', 'my account was stolen'], ['my acc is still banned', 'my account is still banned'],
    ['that is so wild af', 'that is so damn crazy'], ['W my streamer', 'awesome my streamer'], ['its on tiktok ig', 'its on tiktok I guess'], ['thats the link ig', 'thats the link I guess'], ['they ig post later', 'they I guess post later'],
    ['he is crashing out at his mom', 'he is having a tantrum at his mom'], ['no shot is he winning', 'no way is he winning'], ['no shot was that real', 'no way was that real'],
  ])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

describe('what a third of the judged lines still got wrong', () => {
  it.each([
    // What ends or opens a line stands apart from it.
    ['fair price ngl', 'fair price, honestly'], ['bro cannot calculate smh', 'bro cannot calculate, what a shame'], ['SMH bring back', 'what a shame, bring back'],
    ['take honda gng', 'take honda, bro'], ['that is good fr fr', 'that is good, for real'], ['fade tbh u can land it', 'fade, honestly, u can land it'],
    // The verdict on a name or a thing, good or bad.
    ['L mods', 'terrible mods'], ['LL CARDI LL', 'terrible CARDI'], ['L Tays', 'Tays is terrible'], ['yea w car choice', 'yea awesome car choice'],
    ["that's such a w stream", "that's such an awesome stream"], ['Ts peak', 'this is amazing'], ['ray goated', 'ray amazing'], ['holy peak we need this', 'this is amazing, we need this'],
    // Words that broke the sentence around them.
    ['who is the GOAT of tennis?', 'who is the best of tennis?'], ['my irl friend', 'my real-life friend'], ['do it irl', 'do it in real life'],
    ['Leon type shi', 'Leon or something like that'], ['long ass stream', 'long stream'], ['lock in', 'stay focused'], ['you mfs', 'you people'],
    ['yo what is this', 'hey, what is this'], ['yo chat', 'hey, everyone'], ['what the hell chat', 'what the hell, everyone'], ['hi chat!', 'hi, everyone!'],
    ['tuff clip', 'awesome clip'], ['tuff guy', 'tough guy'], ['dis game is hard', 'this game is hard'], ['bro tf you mean', 'bro what the fuck do you mean'],
    ['he is gon lose', 'he is going to lose'], ['bout to go', 'about to go'], ['this is bad wtf', 'this is bad, what the fuck'], ['based take from him', 'respect, take from him'],
    ['he got 100k subs already', 'he got 100k subscribers already'], ['smh my head', 'what a shame'], ['lowkey need a break', 'I kind of need a break'],
    ['hey goat', 'hey legend'], ['he is cheeks', 'he is terrible'], ['slap this nga', 'slap this dude'],
  ])('says %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });

  it.each([
    'l think so', 'LL AND LL', 'LL LL LL', 'the symbol Fr.', 'feed the goat', 'monty python type shit', 'smart ass kid', 'get your lazy ass out', 'he has a big ass', 'kick ass movie',
    'yo mama', 'read the chat', 'we had a friendly chat', 'let us chat', 'a bout to remember', 'based on that', 'what do you mean', 'what the mean value is', 'to dis him', 'oo nga pala', 'gon is my main',
    'we reached the peak', 'my fat ass is tired',
  ])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });

  // Found by a review of the rules above.
  it.each([
    ['fr my head hurts', 'for real my head hurts'], ['the fuck you mean', 'what the fuck do you mean'], ['why the fuck you mean to me', 'why the fuck you mean to me'],
    ['what does tf mean', 'what does tf mean'], ['bad ass guitar solo', 'bad ass guitar solo'], ['hard ass boss', 'hard ass boss'], ['what a crazy chat', 'what a crazy chat'], ['this is a real chat', 'this is a real chat'],
    ['read the damn chat', 'read the damn chat'], ['late night chat', 'late night chat'], ['good night chat', 'good night, everyone'], ["that's a w bro", "that's a win bro"], ["it's a w already", "it's a win already"],
    ['he has been w them', 'he has been with them'], ['not goated', 'not amazing'], ['absolutely goated', 'absolutely amazing'], ['looks goated', 'looks amazing'],
    ['are you fr', 'are you for real'], ['is bro fr', 'is bro for real'], ["he ain't fr", "he ain't for real"], ['im ngl that was good', 'honestly, that was good'],
    ['based solely on the clip', 'based solely on the clip'], ['its a tuff clip', 'its an awesome clip'], ['she dis everyone', 'she dis everyone'], ['LL Cool J is here', 'LL Cool J is here'],
    ['he got 1000 subs gifted', 'he got 1000 subscriptions gifted'], ['yo nobody asked', 'hey, nobody asked'],
  ])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

// Seen on merged rules: "chat" after "let me" is the verb, not the people watching.
describe('chat as a verb', () => {
  it.each(['mods let me chat', 'why wont it let me chat', 'dont let him chat', 'it makes me chat', 'finally i can now chat', 'why cant i now chat', 'can we now chat', 'can we now chat?', 'why cant we now chat'])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
  it.each([['can we go now chat', 'can we go now, everyone'], ['can we now, chat', 'can we now, everyone'], ['did you see him chat', 'did you see him, everyone'], ['watch me chat', 'watch me, everyone'], ['help me chat', 'help me, everyone'], ['can i now, chat', 'can i now, everyone']])('still calls the chat in %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

// A reaction before "goated" is not the thing that is goated: "lol goated" came out as "lol is amazing".
it.each(['super', 'yup', 'yep', 'nope', 'lol', 'gg', 'wow', 'omg', 'yeah', 'bro', 'chat', 'haha', 'you', 'they', 'thats', 'ok', 'lmaoo', 'yooo', 'brooo'])('does not say that "%s" is amazing', (word) => {
  expect(spellOutAbbreviations(`${word} goated`)).toBe(`${word} amazing`);
});
it.each([['wtf goated', 'wtf amazing'], ['super goated player', 'super amazing player'], ['superman goated', 'superman amazing'], ['ngl goated', 'honestly, amazing'], ['fr goated', 'for real amazing']])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });

// "Hell" and "fuck" before "mean" are a question only when it is put to someone.
describe('what someone means', () => {
  it.each(['heaven and hell mean nothing to him', 'these lyrics about hell mean a lot to me', 'people who give a fuck mean well', 'that was a hell mean tackle'])('leaves %s', (line) => { expect(spellOutAbbreviations(line)).toBe(line); });
  it.each([['the hell u mean', 'what the hell do you mean'], ['what the hell do you mean', 'what the hell do you mean'], ['tf mean', 'what the fuck do you mean'], ['fuck you mean', 'what the fuck do you mean'], ['what the fuck mean', 'what the fuck do you mean'], ['what the hell mean', 'what the hell do you mean']])('reads %s', (line, plain) => { expect(spellOutAbbreviations(line)).toBe(plain); });
});

describe('the weight of the rules', () => {
  it('leaves a line that holds another letter, as its callers do', () => { expect(spellOutAbbreviations('Léa gave L to Zoë ngl')).toBe('Léa gave L to Zoë ngl'); });
  // Each \p{L} is some 600 ranges: three hundred rules full of them held 40 MB and froze the first lines for 380 ms.
  it('spells no rule with "any letter"', () => {
    const [[re]] = rules([[String.raw`(\p{L}+)[^\p{L}\p{N}]+x[^\P{L}e]ed\[\p{L}`, '']]) as [[RegExp, string]];
    expect(re.source).not.toMatch(/\\p\{[LN]\}/i);
    expect(re.source).toContain(String.raw`([A-Za-z]+)[^A-Za-z\d]+x[a-df-z]ed\[[A-Za-z]`);
  });
});

describe('what every rule did to two million chat lines', () => {
  it.each([
    // The word before "goated" is a name as often as not: saying "is" was a guess.
    ['mega goated', 'mega amazing'], ['wtff goated', 'wtff amazing'], ['bad goated', 'bad amazing'], ['the ramen goated', 'the ramen amazing'],
    // A verdict has to be due, in capitals too.
    ['that is an L', 'that is a loss'], ['this looks like an L', 'this looks like a loss'], ['he took his W', 'he took his win'], ["that's a W lol", "that's a win lol"], ['massive L, bro', 'massive loss, bro'],
    ["that's a w cause he left", "that's a win cause he left"],
    // The words around settle the form.
    ['they pmo', 'they piss me off'], ['that would pmo', 'that would piss me off'], ['this pmo', 'this pisses me off'], ['thanks for pmo', 'thanks for pissing me off'],
    ['tfw when he leaves', 'that feeling when he leaves'], ['nbd will know', 'nobody will know'], ['nbd bro', 'no big deal bro'], ['smh my head', 'what a shame'],
    ['ure cooked', "you're cooked"], ['ure hungry', "you're hungry"], ['ure young', "you're young"], ['what is in ure bag', 'what is in your bag'],
    ['thats ure problem', 'thats your problem'], ["that's ure problem", "that's your problem"], ['is that ure dog', 'is that your dog'],
    ['ure supposed to win', "you're supposed to win"], ['cuz ure bad at it', "cuz you're bad at it"], ['hope ure ok', "hope you're ok"],
    ['thats what ure supposed to do', "thats what you're supposed to do"], ['i think that ure ok', "i think that you're ok"],
    ['the problem is that ure cooked', "the problem is that you're cooked"], ['wait is this ure car', 'wait is this your car'],
    ['brb rq', 'be right back real quick'], ['let me check rq', 'let me check real quick'], ['play sum music', 'play some music'], ['that was sum crazy', 'that was something crazy'],
    ['get his dumb ahh out', 'get his dumb ass out'], ['he got his old ahh', 'he got his old ass'], ['dumb ahh', 'stupid'],
    ['sub only', 'subscribers-only mode'], ['sub only stream', 'subscribers-only stream'], ['a new sub emote', 'a new subscriber emote'], ['new sub emotes', 'new subscriber emotes'],
    ['can i prime sub here', 'can i subscribe with Prime here'], ["he's a tier 3 sub", "he's a tier 3 subscriber"], ['gift me a tier 3 sub', 'gift me a tier 3 subscription'],
    ['this music is bussin', 'this music is amazing'], ['this food is bussin', 'this food is amazing'], ['this game is complete ass', 'this game is complete garbage'], ['absolute peak', 'absolute perfection'],
    ['he yapped too much', 'he chattered too much'], ['they are both crashouts', 'they are both hotheads'], ['another crash outs compilation', 'another tantrums compilation'],
    ['bro is aura farming', 'bro is showing off'], ['stop trying to aura farm', 'stop trying to show off'], ['this rage bait', 'this provocation'], ["that's rage bait", "that's a provocation"],
    ['he is malding hard', 'he is fuming hard'], ['he is a backseater', 'he is a know-it-all'], ['no more backseaters', 'no more know-it-alls'], ['run it down mid lane', 'lose on purpose'],
    ['she threw that round', 'she lost that round'], ['no shot at winning this', 'no chance at winning this'], ['no shot he did that', 'no way he did that'], ['good but alr', 'good but alright'],
    // Lines the review found lost on the way.
    ["that's a W stream", "that's an awesome stream"], ["he's a W streamer", "he's an awesome streamer"], ['W if you agree', 'win if you agree'], ['W to the mods', 'win to the mods'], ['L and ratio', 'loss and ratio'], ['L to that guy', 'loss to that guy'],
    ['how much is a tier 3 sub', 'how much is a tier 3 subscription'], ['thanks to prime sub', 'thanks to Prime subscription'], ['my only prime sub', 'my only Prime subscription'],
    ['i like ure hair', 'i like your hair'], ['tell ure mom hi', 'tell your mom hi'], ['ure mom', 'your mom'], ['buy sum for the gang', 'buy some for the gang'], ['this sum bullshit', 'this some bullshit'], ['i love you w all my heart', 'i love you with all my heart'], ['i watched that w my mom', 'i watched that with my mom'],
    ['tbh OMEGALUL he left', 'honestly, OMEGALUL he left'], ['tbh*', 'honestly*'], ['*tbh*', '*honestly*'], ['nbd even if you lose', 'no big deal even if you lose'], ['who is in tn', 'who is in tonight'],
    ['52 hours W', '52 hours win'], ['mom and dad W', 'mom and dad win'], ['WW o7', 'awesome o7'], ['stand up this is ass', 'stand up this is terrible'],
  ])('reads %s', (typed, plain) => { expect(spellOutAbbreviations(typed!)).toBe(plain); });
  it.each([
    'can you now chat', 'should we now chat', 'could they now chat', 'we now chat', 'they want to now chat',
    'your W gives a shield', 'W is a champion ability', 'W and smite', 'cast W on him', 'wait for ur W', 'this sum of money', 'this sum is wrong', 'do this sum for me', 'do we now chat', 'he has no W', 'press ctrl+w', 'alt + W', 'throw a W and Q', 'gotta w that one', 'L is black, light is white',
    'stop playing L OMEGALUL L', 'W H OMEGALUL asked', 'l;ove this', 'still no haircut :L', 'fr*nch people', 'real w**k', 'open it in np++', 'KYS = keep yourself safe', 'does np pay him',
    'my WSG grind', 'have you played GTFO', 'check the IMO', 'leave jk alone', 'a good AP mf', 'the drive from tn', 'she got her own probs',
    'that was a good rq', 'i cant even rq', 'yall cant type shit', 'water beats fire', 'he shows mid', 'kick his ass', 'we got swag and goodies', 'You are cheeks', 'I think im tripping', 'whats brb', 'thnks fr the memories',
  ])('leaves %s as typed', (typed) => { expect(spellOutAbbreviations(typed)).toBe(typed); });
  it.each(['how is he now chat', 'what do we do now chat', 'what did you do now chat', 'watch him lose now chat', 'can we go now, chat'])('still calls the chat in %s', (typed) => { expect(spellOutAbbreviations(typed)).toBe(typed.replace(/,? chat$/, ', everyone')); });
});

describe('what the second reading of those lines still found', () => {
  it.each([
    // Another key, a passive or a cast in the line: W is the key.
    ['tahm ult is the eat, the knockup is W, q is a barrel', 'tahm ult is the eat, the knockup is W, q is a barrel'], ['drop W to reset Q', 'drop W to reset Q'], ['w first not q', 'w first not q'],
    ['you can proc your passive with the w trap', 'you can proc your passive with the w trap'], ['she has a w that dashes and if she recasts it she moves', 'she has a w that dashes and if she recasts it she moves'],
    ['R steals health, W increases attack speed, E has a pillar', 'R steals health, W increases attack speed, E has a pillar'], ['W faster clear than E', 'W faster clear than E'],
    ['w gives lifesteal', 'w gives lifesteal'], ['W has a big range', 'W has a big range'], ['W heals on every hit', 'W heals on every hit'], ['w lets them know you are there', 'w lets them know you are there'],
    ['League of L OMEGALUL', 'League of L OMEGALUL'], ['L OMEGALUL SER', 'L OMEGALUL SER'], ['w omegalul rth', 'w omegalul rth'], ['The answer was " L ".', 'The answer was " L ".'],
    // Playing far above the others, when it is said of a game or of how hard.
    ['syndra is smurfing hard', 'syndra is dominating hard'], ['Pog smurfing this game', 'Pog dominating this game'], ['smurfing the lower bracket', 'dominating the lower bracket'],
    ['he was smurfing on this game', 'he was dominating on this game'],
    // The verb needs someone who does it.
    ['mogs are chimeras now', 'mogs are chimeras now'], ['the mogs', 'the mogs'], ['mogging for your weapons', 'mogging for your weapons'],
    ['shiiit high and crashing out', 'shiiit high and crashing out'], ['Lay off the mushrooms you are tripping again', 'Lay off the mushrooms you are tripping again'], ['you know how sticky it gets when you are glazing', 'you know how sticky it gets when you are glazing'],
    ['panic lock in', 'panic lock in'], ['why you lowkey tonight', 'why you lowkey tonight'], ['making her the girl you fumbled', 'making her the girl you let slip away'],
    // Already, before a past; alright, before a goodbye or thanks.
    ['alr spoke about it', 'already spoke about it'], ['yea alr forgot the first one', 'yea already forgot the first one'], ['alr knowing her class', 'already knowing her class'],
    ['someone: alr thank you now you die', 'someone: alright thank you now you die'], ['name_ ALR TTYL', 'name_ alright talk to you later'], ['alr have a good day', 'alright have a good day'],
    ['some dono made him rq', 'some dono made him rq'], ['NT/XP were great', 'NT/XP were great'], ['sup pls', 'sup pls'], ["He's B4 atm", "He's B4 right now"], ['make ure your rent is paid', 'make sure your rent is paid'],
    ['This TF do be a chad', 'This TF do be a chad'], ['pax tf is not in the chest', 'pax tf is not in the chest'], ['cba fuck all this', 'too lazy, fuck all this'],
    ['fat ass farted', 'fat ass farted'], ['long ass fuck', 'so damn long'], ['W OMEGALUL W he is good', 'W OMEGALUL W he is good'], ['new sub love the videos', 'new subscriber love the videos'], ["you're not sub", "you're not subscribed"], ['not sub and use those emotes', 'not subscribed and use those emotes'],
    ['based the true story', 'based the true story'], ['based move by him', 'based move by him'], ['all I saw was cheeks', 'all I saw was cheeks'], ["he thinks I'm dead LMAO", "he thinks I'm dead LMAO"],
    ['chicken broth fr dinner', 'chicken broth for dinner'], ['bro look like ong', 'bro look like ong'],
    ['a roguelike or sm', 'a roguelike or something'], ['sm ite healers', 'sm ite healers'], ['r omegalul lled and sm omegalul ked', 'r omegalul lled and sm omegalul ked'],
    ['admin on np', 'admin on np'], ['it uses tmi list', 'it uses tmi list'], ['TMI dropped the msg', 'TMI dropped the msg'], ["don't need nvr for streaming", "don't need nvr for streaming"], ['i bought an nvr', 'i bought an nvr'], ['the nvr box is full', 'the nvr box is full'], ['SM Cath', 'SM Cath'],
    ['red ull this early', 'red ull this early'], ['smt reference', 'smt reference'], ['they done killed vro', 'they done killed bro'],
  ])('%s', (typed, said) => { expect(spellOutAbbreviations(typed)).toBe(said); });

  it.each([
    ['W song', 'awesome song'], ['W makes sense', 'awesome makes sense'], ['wwww lets go', 'awesome lets go'], ['big W chat', 'big win chat'],
    ['that vlad has to be smurfing', 'that vlad has to be playing on a low-rank account'], ['someone smurfing iron', 'someone playing on a low-rank account iron'],
    ['cube mogs you', 'cube outclasses you'], ['he is mogging you', 'he is outclassing you'], ['bro is crashing out', 'bro is having a tantrum'], ['you are tripping', 'you are talking nonsense'], ['chat lock in', 'chat stay focused'],
    ['alr bro', 'alright bro'], ['they alr have rice', 'they already have rice'], ['ban him rq', 'ban him real quick'], ['yo sup bro', "hey, what's up bro"], ['do it b4 he leaves', 'do it before he leaves'],
    ['thats ure problem', 'thats your problem'], ['is that ure dog', 'is that your dog'], ['make ure mom proud', 'make your mom proud'], ['bro tf is this', 'bro what the fuck is this'], ['cba to play', 'too lazy to play'],
    ['old ass game', 'old game'], ['fat ass fuck', 'fat fuck'], ['she is smurfing this is bronze', 'she is playing on a low-rank account this is bronze'], ['your banned cuh', 'your banned, bro'], ['WWW OMEGALUL Clap', 'awesome OMEGALUL Clap'], ['huge new sub', 'huge new subscription'], ['i will not sub', 'i will not subscribe'], ['based skipping donos', 'respect, skipping donos'], ['this song is cheeks', 'this song is terrible'], ["lol I'm dead", "lol I'm dying of laughter"],
    ['bro is fr crying', 'bro is for real crying'], ['she looks good ong', 'she looks good, I swear'], ['check it ig', 'check it I guess'], ['love you sm', 'love you so much'], ['yeah killed her np', 'yeah killed her no problem'],
    ["that's tmi", "that's too much information"], ['nvr gonna win', 'never gonna win'], ['ull get it', "you'll get it"], ['i heard smt outside', 'i heard something outside'], ['change the song cuh', 'change the song, bro'],
    // What a review of the rules above found they would have taken too.
    ['huge W for the streamers and all of his mods tonight everyone', 'huge win for the streamers and all of his mods tonight everyone'], ['man he fumbled', 'man he messed up'], ['guys bro fumbled', 'guys bro messed up'],
    ['let me make food rq', 'let me make food real quick'], ['i alr see you in the lobby', 'i already see you in the lobby'], ['alr have a good team', 'already have a good team'],
    ["he's been smurfing this whole time", "he's been playing on a low-rank account this whole time"], ['W stream Q&A tonight', 'awesome stream Q&A tonight'], ['WWW deals', 'awesome deals'],
    ['"gg" ngl "wp"', '"gg" honestly "wp"'], ['just check chat ig', 'just check chat I guess'], ['cba fucking grinding', 'too lazy to fucking grinding'], ['ull for sure win', "you'll for sure win"], ['we got killed gng', 'we got killed, bro'],
    ['ur nvr wrong', 'ur never wrong'], ['your nvr gonna win', 'your never gonna win'], ['a nvr ending story', 'a never ending story'], ['ur nvr for real', 'ur never for real'],
    ['sm people here', 'so much people here'], ['sm hate in chat', 'so much hate in chat'], ['sm to do today', 'so much to do today'], ['Sm lag today', 'so much lag today'], ['SM love', 'so much love'],
  ])('still says it: %s', (typed, said) => { expect(spellOutAbbreviations(typed)).toBe(said); });
});

describe('what the hunt of 2026-12-30 found', () => {
  it.each([
    ['thanks for ur twitch sub', 'thanks for ur twitch subscription'], ['ur tier 3 sub expired', 'ur tier 3 subscription expired'], ['ur a tier 3 sub', 'ur a tier 3 subscriber'],
    ['what does unc mean by that ngl', 'what does old man mean by that honestly'], ['what does ngl stand for', 'what does ngl stand for'],
    ['what does ngl means', 'what does ngl means'], ['whats tbh meaning', 'whats tbh meaning'], ['what does smh stands for', 'what does smh stands for'],
    ['young blud', 'young blud'], ['check their imo', 'check their imo'], ['he gon crash out', 'he going to have a tantrum'],
    ['W STREAM W OR L', 'awesome STREAM W OR loss'], ['W STREAM AND W MODS', 'awesome STREAM AND win MODS'],
    ['big W o7', 'big win o7'], ['big W T1', 'big win T1'], ['huge L G2', 'huge loss G2'],
    ["THAT'S A W clip", "THAT'S an awesome clip"], ["that's a W Video", "that's an awesome Video"], ['THATS A W STREAM', 'THATS an awesome STREAM'],
    ['this fire', 'this is amazing'], ['ts fire', 'this is amazing'],
  ])('reads %s', (typed, said) => { expect(spellOutAbbreviations(typed)).toBe(said); });
  it.each(['this fire is hot', 'put out this fire'])('leaves %s', (typed) => { expect(spellOutAbbreviations(typed)).toBe(typed); });
});
