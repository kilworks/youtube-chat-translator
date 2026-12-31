import { describe, expect, it } from 'vitest';
import { parseChatContent } from './emoteParser';
import {
  COMPOSE_MAX_LEN,
  COMPOSE_PANEL_TOP_MARGIN,
  RateLimiter,
  Sequencer,
  computePanelGeom,
  overlayCoversPanel,
  decideComposeAction,
  isLinkOrMentionOnly,
  maskProtected,
  unmaskProtected,
  toucheEchange,
  morceauxAutourDesEmotes,
  rienAEchanger,
  splitCommand,
  motsPourMoteur,
  remettreEmotes,
  sansEmotes,
} from './composeLogic';

// L'emote du composer ([emote:id:nom]) traversait la traduction sans masque et
// le traducteur la jetait : "PogU bonjour" ressortait "こんにちは". Puis, en
// placeholder, elle rendait le chinois vide 7 fois sur 36 : le moteur ne la voit
// plus, elle est remise apres coup.
describe('emotes in your own message', () => {
  const P = '[emote:37233:PogU]';
  const K = '[emote:37226:KEKW]';

  it('sends the engine the words only, lines kept', () => {
    expect(motsPourMoteur(`${P}  bonjour ${K} tout le monde`)).toBe('bonjour tout le monde');
    expect(motsPourMoteur(`ligne un ${P}\n${K} ligne deux`)).toBe('ligne un\nligne deux');
    expect(maskProtected(motsPourMoteur(`${P} salut @Pseudo`)).masked).toBe('salut ⟦2⟧'); // numbered as in the chat, 1 is FACEIT's
  });

  it('puts the emotes back: before stays before, after stays after', () => {
    expect(remettreEmotes('hello everyone', `${P}  bonjour tout le monde`)).toBe(`${P} hello everyone`);
    expect(remettreEmotes('hello everyone', `bonjour tout le monde ${P}`)).toBe(`hello everyone ${P}`);
    expect(remettreEmotes("I'm happy", `${P}${K} je suis content`)).toBe(`${P}${K} I'm happy`);
    expect(remettreEmotes('hello', 'bonjour')).toBe('hello');
  });

  // "noOOOO way he missed" was sent as "way he missed", and "letsGOOOO" was not translated at all.
  it('keeps a word shouted at its end, in lower case, outside links and names', () => {
    expect(motsPourMoteur('letsGOOO on gagne')).toBe('letsgooo on gagne');
    expect(remettreEmotes("let's go we win", 'letsGOOO on gagne')).toBe("let's go we win");
    expect(remettreEmotes('the code', 'le code abCCCdE')).toBe('the code abCCCdE');
    expect(motsPourMoteur('regarde https://x.io/abcGGGG @joeOOOO')).toBe('regarde https://x.io/abcGGGG @joeOOOO');
  });

  it('still leaves out emotes and laughter with held capitals', () => {
    for (const w of ['monkaS', 'monkaSSS', 'catJAM', 'peepoHAPPYYY', 'letsGO', 'kekWWW', 'lulWWW', 'sadgeEEE', 'xdDDDD', 'hahaHAAAA', 'hehEEE', 'hihiHIII', 'rsrsRSSS', 'widePEEPOOOO', 'ratJAMMM', 'abCCCdE', 'kekwWWW', 'copiumMMM', 'sadKEKWWW', 'hopiumMMM', 'plonkKKK']) {
      expect(motsPourMoteur(`so funny ${w} really`)).toBe('so funny really');
    }
    for (const w of ['letsGOOOO', 'nopePPP', 'basedDDD', 'whatTTT']) expect(motsPourMoteur(`so funny ${w} really`)).toBe(`so funny ${w.toLowerCase()} really`);
  });

  it('treats an emote name typed as a word like an emote', () => {
    expect(motsPourMoteur('regarde ce chat PepePls')).toBe('regarde ce chat'); // what 7TV's Tab writes
    expect(motsPourMoteur('pepeLaugh trop drole')).toBe('trop drole');
    expect(remettreEmotes('so funny', 'pepeLaugh trop drole')).toBe('pepeLaugh so funny');
    expect(remettreEmotes('I bought an iPhone', "j'ai acheté un iPhone")).toBe('I bought an iPhone');
    expect(decideComposeAction('catJam monkaS', undefined, undefined, 'fr')).toBe('skip-empty');
  });

  // "ÇokGüzel bir oyun" went out as "Ç üzel bir oyun", and "playStation5 is great" as "is great".
  it.each(['ÇokGüzel bir oyun', 'el señorIto que tal', 'das ist überHype oder', 'playStation5 is great', 'csGO2 tonight', 'eaFC26 later'])(
    'keeps a word with an accent, or a game with its number, in the sentence: "%s"',
    (line) => expect(motsPourMoteur(line)).toBe(line),
  );

  it('still keeps out an emote beside an accented word, with a number, or glued to another script', () => {
    expect(motsPourMoteur('é catJam à')).toBe('é à');
    expect(motsPourMoteur('so funny peepoHappy2024 really')).toBe('so funny really');
    expect(motsPourMoteur('진짜catJam 웃겨')).toBe('진짜 웃겨');
  });

  it('leaves a mention or a link whole when a part of it reads like an emote name', () => {
    expect(motsPourMoteur('salut @pepeLaugh ca va')).toBe('salut @pepeLaugh ca va');
    const link = 'regarde https://www.youtube.com/watch?v=pepeLaugh';
    expect(motsPourMoteur(link)).toBe(link);
    expect(remettreEmotes('hi @pepeLaugh', 'salut @pepeLaugh')).toBe('hi @pepeLaugh');
    // The chat's rule for a handle: separators inside, any script, "_" as a letter.
    expect(motsPourMoteur('merci @ana-maria.pepeLaugh hoy')).toBe('merci @ana-maria.pepeLaugh hoy');
    expect(motsPourMoteur('@たなかpepeLaugh hola')).toBe('@たなかpepeLaugh hola');
    // The mention ends at the comma: what follows it is an emote again, or the engine would get its name.
    expect(motsPourMoteur('@bob,pepeLaugh hola amigo')).toBe('@bob, hola amigo');
    expect(motsPourMoteur('@bob..pepeLaugh hola amigo')).toBe('@bob.. hola amigo');
    // A Latin handle stops where kana begins: the words after it are not the mention.
    expect(motsPourMoteur('@viewer1ありがとうpepeLaugh')).toBe('@viewer1ありがとう');
  });

  // The end of one has the shape of an emote name: cut out, it came back behind the sentence, the link broken.
  it.each([
    ['rejoins discord.gg/abcXYZ pour jouer avec nous', 'join discord.gg/abcXYZ to play with us'],
    ['ma chaine est twitch.tv/maChaine les amis', 'my channel is twitch.tv/maChaine my friends'],
    ['le lien est @monsite.com/abcXYZ les amis', 'the link is @monsite.com/abcXYZ my friends'],
    ['ecris a monNom@example.com les amis', 'write to monNom@example.com my friends'],
    ['regarde lienhttps://monsite.quebec/abcXYZ les amis', 'look at lienhttps://monsite.quebec/abcXYZ my friends'],
  ])('leaves the link whole, https or not: %s', (typed, translated) => {
    expect(motsPourMoteur(typed)).toBe(typed);
    expect(remettreEmotes(translated, typed)).toBe(translated);
    // An emote beside it is still one.
    expect(motsPourMoteur(`pepeLaugh ${typed}`)).toBe(typed);
    expect(remettreEmotes(translated, `pepeLaugh ${typed}`)).toBe(`pepeLaugh ${translated}`);
  });

  it('ends a link where an emote picked right behind it starts', () => {
    expect(motsPourMoteur(`viens sur discord.gg/abcXYZ${K} les amis`)).toBe('viens sur discord.gg/abcXYZ les amis');
    expect(remettreEmotes('come to discord.gg/abcXYZ', `viens sur discord.gg/abcXYZ${K}`)).toBe(`come to discord.gg/abcXYZ ${K}`);
  });

  it('keeps two emotes in a row apart', () => {
    expect(remettreEmotes('hello', 'bonjour pepeLaugh pepeHands')).toBe('hello pepeLaugh pepeHands');
    expect(remettreEmotes('hello', 'pepeLaugh pepeHands bonjour')).toBe('pepeLaugh pepeHands hello');
    expect(remettreEmotes('hi friend', 'salut pepeLaugh ami pepeHands')).toBe('hi friend pepeLaugh pepeHands');
  });

  it('moves an emote typed between words after them', () => {
    expect(remettreEmotes('hello friends how are you', `salut les amis ${K} comment allez vous`)).toBe(
      `hello friends how are you ${K}`,
    );
    expect(morceauxAutourDesEmotes('a b', `${P} a ${K} b`)).toEqual(['', ' a b ', '']);
  });

  it('sees a translation handed back unchanged as nothing to swap', () => {
    expect(rienAEchanger(`hello friends ${K}  how are you`, `Hello friends ${K} how are you`)).toBe(true);
    expect(rienAEchanger('bonjour', 'hello')).toBe(false);
  });

  it('has nothing to translate when the message is only emotes', () => {
    expect(decideComposeAction(' [emote:37233:PogU]  [emote:1:KEKW] ', undefined, undefined, 'ja')).toBe('skip-empty');
  });
});

describe('decideComposeAction', () => {
  it.each(['/w some_user hola amigo como estas', '/ban some_user por decir tonterias', '/me', '/meow hola a todos los amigos', '!sr la cancion', '!sr 残酷な天使のテーゼ', '!hola', '!duel @some_user cien puntos', '!sr https://example.com/abc la cancion', '!cancion example.com/abc la cancion', '!sr la cancion pepeLaugh', '!sr la cancion [emote:1:peepoHappy]', '!song-request la cancion', '  /w some_user hola amigo'])(
    'leaves the command "%s" alone',
    (text) => expect(decideComposeAction(text, undefined, 'es', 'en')).toBe('skip-command'),
  );

  it.each([
    ['/me saluda a todos los amigos', '/me ', 'saluda a todos los amigos'],
    ['/ME  hola', '/ME  ', 'hola'],
    ['!tts hola amigo como estas hoy', '!tts ', 'hola amigo como estas hoy'],
    ['!tts[emote:1:KEKW] hola amigo como estas hoy', '!tts', '[emote:1:KEKW] hola amigo como estas hoy'],
    ['!tts @some_user hola amigo como estas', '!tts ', '@some_user hola amigo como estas'],
    ['!tts 今日はとてもいい天気ですね', '!tts ', '今日はとてもいい天気ですね'],
    ['!tts-es hola amigo como estas hoy', '!tts-es ', 'hola amigo como estas hoy'],
    ['!tts:hola amigo como estas hoy', '!tts', ':hola amigo como estas hoy'],
    ['!tts:no way he did that again', '!tts', ':no way he did that again'],
    ['!tts:je suis vraiment content', '!tts', ':je suis vraiment content'],
    ['!tts:fr hola amigo como estas hoy', '!tts:fr ', 'hola amigo como estas hoy'],
    ['!tts:pt-BR hola amigo como estas hoy', '!tts:pt-BR ', 'hola amigo como estas hoy'],
    ['!rank.eu hola amigo como estas hoy', '!rank.eu ', 'hola amigo como estas hoy'],
    ['!加油，大家一起努力吧朋友们', '!加油', '，大家一起努力吧朋友们'],
  ])('keeps the command of "%s" apart from its sentence', (text, command, body) => {
    expect(splitCommand(text)).toEqual({ command, body });
    expect(decideComposeAction(text, undefined, 'es', 'en')).toBe('translate');
  });

  it.each(['hola / adios amigos', '¡hola amigos!', '/ hola amigos', 'usa /w para hablar conmigo'])(
    'does not take "%s" for a command',
    (text) => expect(decideComposeAction(text, undefined, 'es', 'en')).toBe('translate'),
  );

  it('skips empty / whitespace-only input', () => {
    expect(decideComposeAction('', undefined, undefined, 'en')).toBe('skip-empty');
    expect(decideComposeAction('   ', undefined, undefined, 'en')).toBe('skip-empty');
  });

  it('skips fragments below the minimum length', () => {
    expect(decideComposeAction('a', undefined, undefined, 'en', 2)).toBe('skip-short');
  });

  // Counted as two, like the chat's (chatLength): "yes" and "right" are one character there.
  it.each(['好', '对', '네'])('translates the one-character word "%s"', (word) => {
    expect(decideComposeAction(word, undefined, undefined, 'en')).toBe('translate');
  });
  it.each(['草', '哈', 'ㅋ', 'ㅠ', 'é', '?'])('still skips "%s", which is no word', (sign) => {
    expect(decideComposeAction(sign, undefined, undefined, 'en')).toMatch(/^skip-(?:noise|short)$/);
  });

  it('skips chat noise (laughter / emoji spam)', () => {
    expect(decideComposeAction('wwww', undefined, undefined, 'en')).toBe('skip-noise');
    expect(decideComposeAction('jajaja', undefined, undefined, 'en')).toBe('skip-noise');
  });

  it('skips when the detected source already equals the target', () => {
    expect(decideComposeAction('hello there friend', undefined, 'en', 'en')).toBe('skip-same-lang');
    expect(decideComposeAction('hello there friend', undefined, 'EN', 'en')).toBe('skip-same-lang');
  });

  it('still translates when detection is uncertain (let the provider auto-detect)', () => {
    expect(decideComposeAction('some ambiguous text', undefined, undefined, 'en')).toBe('translate');
  });

  it('dedups identical consecutive text', () => {
    expect(decideComposeAction('bonjour tout le monde', 'bonjour tout le monde', 'fr', 'en')).toBe('skip-unchanged');
    // Trailing whitespace must not defeat dedup.
    expect(decideComposeAction('bonjour  ', 'bonjour', 'fr', 'en')).toBe('skip-unchanged');
  });

  it('translates fresh foreign text', () => {
    expect(decideComposeAction('bonjour tout le monde', undefined, 'fr', 'en')).toBe('translate');
  });

  it('skips text longer than the cap', () => {
    expect(decideComposeAction('a'.repeat(COMPOSE_MAX_LEN + 1), undefined, 'fr', 'en')).toBe('skip-long');
  });

  it('skips link/mention-only input', () => {
    expect(decideComposeAction('https://kick.com/foo', undefined, undefined, 'en')).toBe('skip-noise');
    expect(decideComposeAction('discord.gg/abcXYZ', undefined, undefined, 'en')).toBe('skip-noise');
    expect(decideComposeAction('@alice @bob', undefined, undefined, 'en')).toBe('skip-noise');
    expect(decideComposeAction('@alice faceit?', undefined, undefined, 'pt')).toBe('skip-noise');
  });

  it('skips pure streaming slang (gg/ez/poggers)', () => {
    expect(decideComposeAction('gg ez poggers', undefined, undefined, 'en')).toBe('skip-noise');
  });
});

describe('maskProtected / unmaskProtected', () => {
  it('shields @handles and URLs, then restores them', () => {
    const typed = 'hey @cool.user check https://kick.com/x nice';
    const { masked, tokens } = maskProtected(typed);
    expect(masked).not.toContain('@cool.user');
    expect(masked).not.toContain('https://');
    expect(tokens).toEqual(['@cool.user', 'https://kick.com/x']);
    // A translator that keeps the placeholders → handles/links come back intact.
    const translated = masked.replace('hey', 'salut').replace('check', 'regarde').replace('nice', 'sympa');
    const restored = unmaskProtected(translated, tokens, typed);
    expect(restored).toContain('@cool.user');
    expect(restored).toContain('https://kick.com/x');
  });
  it('shields a link typed without https too', () => {
    const typed = 'rejoins discord.gg/abcXYZ, ou www.example.com/chemin @cool.user';
    const { masked, tokens } = maskProtected(typed);
    expect(masked).not.toMatch(/discord|example|cool/);
    expect(tokens).toEqual(['discord.gg/abcXYZ', 'www.example.com/chemin', '@cool.user']);
    expect(unmaskProtected(masked, tokens, typed)).toBe(typed);
  });
  it('takes a link with https to the next space, without the punctuation of the sentence', () => {
    const { tokens } = maskProtected("regarde https://example.com/wiki/Don't_Panic, puis (https://example.com/a_(b)).");
    expect(tokens).toEqual(["https://example.com/wiki/Don't_Panic", 'https://example.com/a_(b)']);
  });
  it('leaves a laugh typed "www..." to the sentence', () => {
    expect(maskProtected('草www...今日も最高').masked).toContain('今日も最高');
  });
  // The laugh was read with the address, which ended at the apostrophe.
  it('keeps the address behind such a laugh whole', () => {
    expect(maskProtected("草www...https://example.com/Don't?token=abc").tokens).toEqual(['www', "https://example.com/Don't?token=abc"]);
  });
  it.each([
    ['www...@별빛', ['www', '@별빛']],
    ['草www...今日も@별빛 最高', ['www', '@별빛']],
    ['草www...hi@별빛', ['www', '@별빛']],
    ['草www...(@별빛)', ['www', '@별빛']],
    ['www..é.example/x?token=abc', ['www..é.example/x?token=abc']],
    ['www...@some_user hi', ['www', '@some_user']],
    ['草www...https://example.com/a', ['www', 'https://example.com/a']],
    ['www..example.academy/x?token=abc', ['www..example.academy/x?token=abc']],
  ])('keeps a name or an address behind such a laugh: %s', (line, kept) => {
    const { masked, tokens } = maskProtected(line);
    expect(tokens).toEqual(kept);
    // A kept name may get a space before it.
    expect(unmaskProtected(masked, tokens, line).replace('hi @', 'hi@')).toBe(line);
  });
  // The rule for a channel's address let its end go out as words.
  it.each(["youtube.com/@some-name'b?token=abc", "youtube.com/@some-name?q=it's&token=abc", 'youtube.com/@some-name/a，b?token=abc', 'youtube.com/@some-name?q=猫、犬&token=abc', 'youtube.com/@some-name%3Ftoken%3Dabc', "youtube.com/@some.name/a'b?token=abc", 'youtube.com/@some.name/a，b?token=abc', "youtube.com/@some-name'b.html/x?token=abc", "youtube.com/@some-name/Don't_Panic", 'youtube.com/@some-name/a，b/abc', "youtube.com/@たなか太郎'b?token=abc", "m.youtube.com/@some-name'b?token=abc"])('keeps the address of a channel whole: %s', (link) => {
    expect(maskProtected(`voir ${link} ok`).tokens).toEqual([link]);
    expect(parseChatContent(`voir ${link} ok`).links).toEqual([link]);
  });
  it.each([
    ['youtube.com/@たなか太郎，太好笑了', ['youtube.com/@たなか太郎']],
    ['youtube.com/@some-name，24/7直播', ['youtube.com/@some-name']],
    ['youtube.com/@たなか太郎、x.com/a?b=1', ['youtube.com/@たなか太郎', 'x.com/a?b=1']],
    ['youtube.com/@bob,youtube.com/@たなか太郎 hi', ['youtube.com/@bob', 'youtube.com/@たなか太郎']],
    ["youtube.com/@bob'youtube.com/@たなか太郎?token=abc", ['youtube.com/@bob', 'youtube.com/@たなか太郎?token=abc']],
    ['youtube.com/@bob[emote:1:KEKW]youtube.com/@some-name?token=abc', ['youtube.com/@bob', 'youtube.com/@some-name?token=abc']],
    ['youtube.com/@bob,hello friends', ['youtube.com/@bob']],
    ['youtube.com/@bob...merci', ['youtube.com/@bob']],
    ['youtube.com/@たなか太郎、x.com?b=1', ['youtube.com/@たなか太郎', 'x.com?b=1']],
    ['youtube.com/@たなか太郎、youtube.com/@some-name', ['youtube.com/@たなか太郎', 'youtube.com/@some-name']],
    ['www...@別-名', ['www', '@別-名']],
  ])('still ends the address or the name of a channel where it ends: %s', (line, kept) => expect(maskProtected(line).tokens).toEqual(kept));
  it.each(["www.example.com/wiki/Don't_Panic", 'www.example.com/wiki/けいおん！の曲'])('keeps %s to the space, as with https', (link) => {
    expect(maskProtected(`regarde ${link} les amis`).tokens).toEqual([link]);
  });
  // No path, no query: the name ends where the sentence starts, as in the chat. Kept up to the space, "で配信してる" was sent untranslated.
  it.each([
    ['これ見て www.youtube.comで配信してる', 'www.youtube.com'],
    ['看www.bilibili.com很好看', 'www.bilibili.com'],
    ['www.twitch.tvの配信見た', 'www.twitch.tv'],
    ['www.example.com。よろしく', 'www.example.com'],
    ['www.twitch.tvの配信見た?', 'www.twitch.tv'],
    ['www.twitch.tvで24/7配信してる', 'www.twitch.tv'],
  ])('leaves the words glued behind a www name to the engine: %s', (line, link) => {
    expect(maskProtected(line).tokens).toEqual([link]);
  });
  // Only a bare name with words glued to it is cut. Anything else stays whole, as before.
  it.each([
    'www.пример.рф/секрет',
    'www.例え.jp/パス',
    'www.例え.jp/a',
    'www.السلام.com/abc',
    'www.한국.kr/비밀',
    'www.user:pass@site.com/x',
    'www.site.com@user',
    'www.site.comで/secret/abc',
    'www.site.comで／secret',
    'www.site.comで1/secret',
    'www.site.comで?パス',
    'www.site.comで#секрет',
    'www.site.comで%2Fsecret',
    'www.site.comで@user',
    'www.my.siteカ.com',
    'www.site.中国',
    'www.例え.テスト',
    'www.sub.abcニュース.みんな',
  ])('keeps whole what is more than a bare name with words: %s', (link) => {
    expect(maskProtected(link).tokens).toEqual([link]);
  });
  it('keeps a value glued behind a www name at home', () => {
    expect(maskProtected('www.example.com，看?token=abc').tokens).toEqual(['www.example.com，看?token=abc']);
  });
  it('leaves the question mark of an Arabic sentence to the engine', () => {
    const { masked, tokens } = maskProtected('هل رأيت discord.gg/abc؟');
    expect(tokens).toEqual(['discord.gg/abc']);
    expect(masked).toMatch(/⟧؟$/);
  });
  // Google's Cantonese answer, verbatim from the free endpoint.
  it('restores a placeholder the engine padded with spaces', () => {
    expect(unmaskProtected('⟦ 2 ⟧ 哈哈，我朋友，呢個動作真係好好', ['@el.toro'], '@el.toro haha')).toBe('@el.toro 哈哈，我朋友，呢個動作真係好好');
  });
  /** `typed` sent, then back from an engine that said `answer`, given the places it was sent. */
  const through = (typed: string, answer: (...places: string[]) => string): string => {
    const { masked, tokens } = maskProtected(typed);
    return unmaskProtected(answer(...(masked.match(/⟦\d+⟧/g) ?? [])), tokens, typed);
  };

  it('puts a name the engine dropped in front, a link at the end, each once', () => {
    expect(through('mira https://example.com/abc @some_user ahora', () => 'look now')).toBe('@some_user look now https://example.com/abc');
    expect(through('hola @some_user, gracias @some_user', (a) => `hello ${a}, thanks`)).toBe('hello @some_user, thanks');
    expect(through('hola @some_user. que tal', () => 'hello. how are you')).toBe('@some_user hello. how are you');
  });
  it('leaves no piece of a placeholder pulled apart, nor a hole where it was', () => {
    expect(through('hola @some_user que tal', (a) => `hello ⟧ how are you ${a.slice(0, -1)}`)).toBe('@some_user hello how are you');
  });
  it('puts a space back between a place and the word it was glued to, and leaves lines apart', () => {
    expect(through('mira https://example.com/abc ahora', (a) => `look${a}now`)).toBe('look https://example.com/abc now');
    expect(through('mira a @some_user y @other_user', (a, b) => `look at ${a}${b}`)).toBe('look at @some_user @other_user');
    expect(through('hola @some_user\nmira x.com/abc', (a, b) => `hello ${a}\nlook ${b}`)).toBe('hello @some_user\nlook x.com/abc');
  });
  // Its number is 1 in the chat: a name or a link numbered so came back as FACEIT.
  it('keeps FACEIT beside names and links, in its place or at the end', () => {
    expect(through('@some_user faceit is down, see x.com/abc', (a, b, c) => `${a} ${b} caiu, veja ${c}`)).toBe('@some_user FACEIT caiu, veja x.com/abc');
    expect(through('i hate Faceit so much', (a) => `odeio ${a}tanto`)).toBe('odeio FACEIT tanto');
    expect(through('i hate faceit so much', () => 'odeio tanto')).toBe('odeio tanto FACEIT');
    // Not inside a link or a name, nor in a line with brackets of its own.
    expect(maskProtected('@faceit faceit.com/abc').tokens).toEqual(['@faceit', 'faceit.com/abc']);
    expect(through('i hate ⟦faceit⟧ and ⟦1⟧', () => 'odeio ⟦faceit⟧ e ⟦1⟧')).toBe('odeio ⟦faceit⟧ e ⟦1⟧');
  });
  // The name alone would take the place of the whole message.
  it.each(['', '⟧ ⟦2', '⟦2⟧.'])('gives the message back when no word came: "%s"', (answer) => {
    expect(through('@some_user no vas a ganar', () => answer)).toBe('@some_user no vas a ganar');
  });
  // A place there would come back as "friend @s".
  it('takes an at sign inside a word for a letter of it', () => {
    expect(maskProtected('hola amig@s, AMIG@S, compañer@s, cuota@1.85').tokens).toEqual([]);
    expect(maskProtected('ありがとう@some_user (@other_user)').tokens).toEqual(['@some_user', '@other_user']);
  });
  it('still keeps a name typed against a word when it can be nothing else, or against another name', () => {
    expect(maskProtected('gracias@some_user, hola@viewer23, gracias@someUser').tokens).toEqual(['@some_user', '@viewer23', '@someUser']);
    // A capital, then small letters: a name, never the letter of a word.
    expect(maskProtected('merci@Rose pour le raid, hola 1v1@Bob, -@Carlos').tokens).toEqual(['@Rose', '@Bob', '@Carlos']);
    expect(maskProtected('gracias @some_user@bob').tokens).toEqual(['@some_user', '@bob']);
    expect(through('gracias@some_user por venir', (a) => `thanks${a} for coming`)).toBe('thanks @some_user for coming');
    expect(motsPourMoteur('gracias@someUser por venir')).toBe('gracias@someUser por venir');
  });
  it('reads a YouTube handle typed against a word up to its end', () => {
    expect(maskProtected('gracias@user-a1b2c3, hola@josé_luis, hola@たなか太郎, merci@Émilie-Rose').tokens).toEqual(['@user-a1b2c3', '@josé_luis', '@たなか太郎', '@Émilie-Rose']);
    // Letters only: a name or a word, whole in both cases, never cut at its "-" or ".".
    expect(maskProtected('gracias@viewer-one, hola@el.toro').tokens).toEqual(['gracias@viewer-one', 'hola@el.toro']);
    expect(maskProtected('amig@s-y-amigas, meet@8pm').tokens).toEqual([]);
  });
  // "hola@bob" is a name, "c@sino" a word: nobody can tell, so neither goes to an engine nor changes.
  it('keeps a word whole when what follows its at sign may be a name', () => {
    expect(maskProtected('hola@bob que tal, c@sino').tokens).toEqual(['hola@bob', 'c@sino']);
    expect(through('hola@bob que tal', (a) => `${a} how are you`)).toBe('hola@bob how are you');
  });
  it('is a no-op when there is nothing to protect', () => {
    const { masked, tokens } = maskProtected('bonjour tout le monde');
    expect(masked).toBe('bonjour tout le monde');
    expect(tokens).toEqual([]);
    expect(unmaskProtected('hello everyone', tokens, 'bonjour tout le monde')).toBe('hello everyone');
  });
});

describe('isLinkOrMentionOnly', () => {
  it('detects link/mention-only text', () => {
    expect(isLinkOrMentionOnly('https://example.com')).toBe(true);
    expect(isLinkOrMentionOnly('@user')).toBe(true);
    expect(isLinkOrMentionOnly('@user https://x.io')).toBe(true);
  });
  it('passes text with real words', () => {
    expect(isLinkOrMentionOnly('@user check this https://x.io')).toBe(false);
    expect(isLinkOrMentionOnly('bonjour')).toBe(false);
    expect(isLinkOrMentionOnly('')).toBe(false);
  });
});

describe('Sequencer', () => {
  it('hands out monotonic ids and only the newest is current', () => {
    const s = new Sequencer();
    const a = s.next();
    const b = s.next();
    expect(b).toBeGreaterThan(a);
    expect(s.isCurrent(a)).toBe(false);
    expect(s.isCurrent(b)).toBe(true);
    expect(s.current).toBe(b);
  });
});

describe('RateLimiter', () => {
  it('allows up to max within the window, then denies', () => {
    const rl = new RateLimiter(2, 1000);
    expect(rl.tryAcquire(0)).toBe(true);
    expect(rl.tryAcquire(0)).toBe(true);
    expect(rl.tryAcquire(0)).toBe(false);
  });

  it('recovers once the window slides past old hits', () => {
    const rl = new RateLimiter(1, 1000);
    expect(rl.tryAcquire(0)).toBe(true);
    expect(rl.tryAcquire(500)).toBe(false);
    expect(rl.tryAcquire(1001)).toBe(true);
  });
});

describe('computePanelGeom', () => {
  const VP = { innerWidth: 1000, innerHeight: 800, keyboardInset: 0 };

  it('sits just above the composer, matching its width', () => {
    const g = computePanelGeom({ left: 100, top: 700, width: 300 }, VP);
    expect(g.left).toBe(100);
    expect(g.width).toBe(300);
    expect(g.bottom).toBe(106); // 800 - 700 + 6 gap
  });

  it('clamps horizontally so the chip never leaves the viewport', () => {
    expect(computePanelGeom({ left: 950, top: 700, width: 300 }, VP).left).toBe(696); // 1000-300-4
    expect(computePanelGeom({ left: -50, top: 700, width: 300 }, VP).left).toBe(4);
  });

  it('lifts above the on-screen keyboard', () => {
    const g = computePanelGeom({ left: 100, top: 760, width: 300 }, { ...VP, keyboardInset: 300 });
    expect(g.bottom).toBe(304); // keyboard floor 300+4 beats the 46px composer-relative offset
  });

  it('rises above an overlay that opens over the composer', () => {
    const g = computePanelGeom({ left: 100, top: 700, width: 300 }, VP, 500);
    expect(g.bottom).toBe(306); // 800 - 500 + 6
  });

  it('ignores an overlay that is below the composer top', () => {
    const g = computePanelGeom({ left: 100, top: 400, width: 300 }, VP, 600);
    expect(g.bottom).toBe(406); // 800 - 400 + 6, obstacle ignored
  });

  it('keeps the top edge on-screen for a tall stack', () => {
    const g = computePanelGeom({ left: 100, top: 20, width: 300 }, VP);
    expect(g.bottom).toBe(VP.innerHeight - COMPOSE_PANEL_TOP_MARGIN); // 770
  });
});

/**
 * Quelle frappe echange le message contre sa traduction.
 *
 * Tab est la touche qui deplace le focus, donc la prendre a un cout reel. Ces
 * cas sont ce qui le rend acceptable : elle n'est prise qu'avec l'apercu a
 * l'ecran (verifie par l'appelant), Shift+Tab passe toujours, et un lecteur qui
 * navigue au clavier peut la rendre entierement a la navigation.
 */
describe('toucheEchange', () => {
  const frappe = (key: string, mods: Partial<KeyboardEvent> = {}) => ({
    key,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    ...mods,
  });

  it('takes Tab when Tab is the chosen key', () => {
    expect(toucheEchange(frappe('Tab'), 'tab-and-enter')).toBe(true);
  });

  // La sortie de secours d'un lecteur au clavier : reculer hors de la boite de
  // saisie doit marcher meme quand l'apercu est la.
  it('always leaves Shift+Tab alone', () => {
    expect(toucheEchange(frappe('Tab', { shiftKey: true }), 'tab-and-enter')).toBe(false);
    expect(toucheEchange(frappe('Tab', { shiftKey: true }), 'ctrl-enter')).toBe(false);
  });

  it('gives Tab back entirely in ctrl-enter mode', () => {
    expect(toucheEchange(frappe('Tab'), 'ctrl-enter')).toBe(false);
  });

  // Ctrl/Cmd+Entree etait le seul raccourci et n'avait aucun test. Il doit
  // survivre aux deux modes, sinon ce reglage retire un geste au lieu d'en
  // ajouter un.
  it('keeps Ctrl and Cmd Enter working in both modes', () => {
    for (const mode of ['tab-and-enter', 'ctrl-enter'] as const) {
      expect(toucheEchange(frappe('Enter', { ctrlKey: true }), mode)).toBe(true);
      expect(toucheEchange(frappe('Enter', { metaKey: true }), mode)).toBe(true);
    }
  });

  // Entree nu envoie le message sur Kick : le lui prendre enverrait le message
  // original a chaque fois qu'on voulait sa traduction.
  it('never takes a bare Enter, which is how Kick sends', () => {
    expect(toucheEchange(frappe('Enter'), 'tab-and-enter')).toBe(false);
    expect(toucheEchange(frappe('Enter'), 'ctrl-enter')).toBe(false);
  });

  it('ignores everything else', () => {
    for (const k of ['a', ' ', 'Escape', 'ArrowDown', 'Backspace']) {
      expect(toucheEchange(frappe(k), 'tab-and-enter')).toBe(false);
    }
  });
});

// Handles in any script, as YouTube allows them, are shielded whole in your outgoing message.
describe('handles beyond a-z in the composer', () => {
  it.each(['@viewer-one', '@josé_luis', '@たなか太郎', '@राहुल', '@el.toro'])('shields %s whole', (handle) => {
    const { masked, tokens } = maskProtected(`merci ${handle}. à plus https://x.io/a`);
    expect(tokens).toEqual([handle, 'https://x.io/a']);
    expect(masked).toBe('merci ⟦2⟧. à plus ⟦3⟧'); // numbered as in the chat, 1 is FACEIT's
  });

  it("keeps a channel's address whole, with or without https", () => {
    for (const address of ['youtube.com/@たなか太郎', 'm.youtube.com/@たなか太郎/live', 'www.youtube.com/@たなか太郎', 'https://www.youtube.com/@たなか太郎', 'youtube.com/@josé·luis?si=abc', 'youtube.com/@some-name']) {
      expect(maskProtected(`mira ${address}, amigos`)).toEqual({ masked: 'mira ⟦2⟧, amigos', tokens: [address] });
    }
  });

  it('treats a line of such handles as nothing to translate', () => {
    expect(isLinkOrMentionOnly('@viewer-one @たなか太郎 @राहुल')).toBe(true);
    expect(isLinkOrMentionOnly('@たなか太郎 ありがとう')).toBe(false);
  });
});

describe('the handle rule in the composer, after review', () => {
  it('shields only the handle when words are glued to it', () => {
    expect(maskProtected('@viewer1ありがとう').masked).toBe('⟦2⟧ありがとう');
    expect(maskProtected('@bob...merci beaucoup').masked).toBe('⟦2⟧...merci beaucoup');
    expect(isLinkOrMentionOnly('@viewer1ありがとう')).toBe(false);
    expect(isLinkOrMentionOnly('@bob...merci beaucoup')).toBe(false);
  });

  it('leaves a one character "handle" as text', () => {
    expect(maskProtected('@5 merci').tokens).toEqual([]);
  });
});

it('reads a long unbroken run of letters without holding the page', () => {
  for (const run of ['a'.repeat(5000), `@${'a'.repeat(5000)}`, `hola@${'a'.repeat(5000)}`, '@ab'.repeat(1700)]) {
    const t0 = performance.now();
    expect(sansEmotes(run)).toBe(run);
    expect(performance.now() - t0).toBeLessThan(150);
  }
});

describe('a real name shaped like an emote name', () => {
  it('stays in the sentence the engine translates', () => {
    for (const text of ['I use macOS every day', 'my youTube channel is live', 'we play gtaRP tonight', 'he was on afreecaTV before']) {
      expect(motsPourMoteur(text)).toBe(text);
    }
    expect(motsPourMoteur('so funny pepeLaugh on youTube')).toBe('so funny on youTube');
    expect(motsPourMoteur("macOS's update, youTube!")).toBe("macOS's update, youTube!");
  });

  it('is kept for a site, a game, a product, a person and a German plural', () => {
    const names = ['macOS', 'watchOS', 'youTube', 'tikTok', 'whatsApp', 'openAI', 'chatGPT', 'appleTV', 'csGO', 'gtaV', 'gtaRP', 'dayZ', 'leBron', 'javaScript', 'zuschauerInnen', 'moderatorInnen', 'gamingPCs', 'youTubers', 'liverpoolFC', 'characterAI'];
    expect(names.filter((w) => motsPourMoteur(`I saw ${w} today`) !== `I saw ${w} today`)).toEqual([]);
  });

  it('still takes out an emote name that ends like a product or holds one', () => {
    for (const w of ['peepoTV', 'catTV', 'monkaOS', 'youTubeJam', 'dayZed', 'wavePC', 'kekTV', 'omegaPC', 'pogOS', 'monkaS', 'monkaSSS', 'catJAM', 'peepoHAPPYYY', 'letsGO', 'kekWWW', 'sadgeEEE', 'hahaHAAAA', 'ratJAMMM', 'abCCCdE']) {
      expect(motsPourMoteur(`so funny ${w} really`), w).toBe('so funny really');
    }
  });
});

describe('overlayCoversPanel', () => {
  // The chat in its own window, 402 px wide: the box to write in is near its foot.
  const composer = { left: 56, top: 512, width: 280 };
  const covers = (left: number, top: number, width: number, height: number) =>
    overlayCoversPanel({ left, top, right: left + width, bottom: top + height }, composer, 470);

  it('is true for a popup standing on the composer', () => {
    expect(covers(20, 200, 360, 306)).toBe(true);
  });

  it('is false for our language menu at the top of the chat', () => {
    expect(covers(4, 60, 394, 340)).toBe(false);
  });

  it('is false for a dialog beside the composer, however low it ends', () => {
    expect(covers(340, 76, 60, 430)).toBe(false);
  });

  it('is false for what opens below the composer or over it', () => {
    expect(covers(56, 530, 280, 60)).toBe(false);
    expect(covers(0, 48, 402, 540)).toBe(false);
  });
});

describe('a name typed against a mark that belongs to no Latin letter', () => {
  it.each([
    ['\u2764\uFE0F@alice bonjour', '@alice', '\u2764\uFE0F'],
    ['1\uFE0F\u20E3@alice bonjour', '@alice', '1\uFE0F\u20E3'],
    ['\u0E2A\u0E27\u0E31\u0E2A\u0E14\u0E35@alice', '@alice', '\u0E2A\u0E27\u0E31\u0E2A\u0E14\u0E35'],
  ])('%s keeps the name alone, and the mark where it was', (draft, name, before) => {
    const { masked, tokens } = maskProtected(draft);
    expect(tokens).toEqual([name]);
    expect(masked.startsWith(before)).toBe(true);
  });
  it('still holds a whole Latin word back, its accents typed apart included', () => {
    expect(maskProtected('jose\u0301@bob').masked).not.toContain('bob');
    expect(maskProtected('jose\u0301@bob').masked).not.toContain('jos');
  });
});
