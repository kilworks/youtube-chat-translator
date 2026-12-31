import { describe, expect, it } from 'vitest';
import { trimForEngine } from './filters';
import { saySlangLine, saySlangWords } from './chatSlang';
import { linkMark } from '~/shared/links';
import { confidentLanguage } from './langDetect';
import { LANG_CORPUS } from './langCorpus';

describe('a line made of one slang expression', () => {
  // Google, before: "oh the cow", "no" (from Maori), "what a wave", "Noisu", "lies", "I'm here" (from Slovak).
  it.each([
    ['oh la vache', 'fr', 'oh mon Dieu'],
    ['vlw', 'pt', 'obrigado'],
    ['no mames?', 'es', 'no lo puedo creer?'],
    ['ないす！', 'ja', 'ナイス！'],
    ['лагает', 'ru', 'есть лаги'],
    ['Boa mano', 'pt', 'muito bem, mano'],
    ["C’est pas terrible...", 'fr', "ce n'est pas très bon..."],
    ['Läuft bei dir', 'de', 'du machst das großartig'],
    ['NOSSAAAA', 'pt', 'meu Deus'],
  ])('%s', (line, language, plain) => {
    expect(saySlangLine(line, [undefined, undefined])).toEqual({ text: plain, language });
  });

  it('is left as typed when the line, or else the channel, is known to be in another language', () => {
    expect(saySlangLine('que onda', ['pt', 'es'])).toBeUndefined();
    expect(saySlangLine('que mito', ['es', undefined])).toBeUndefined();
    expect(saySlangLine('nossa', [undefined, 'it'])).toBeUndefined();
    // What the line says of itself comes before its channel.
    expect(saySlangLine('nossa', ['pt', 'en'])).toEqual({ text: 'meu Deus', language: 'pt' });
    expect(saySlangLine('que mito', [undefined, 'pt-BR'])).toEqual({ text: 'que lenda', language: 'pt' });
  });

  it('waits for the language when another one has the same words', () => {
    for (const line of ['que mito', 'que onda', 'que manco', 'que crack', 'manda salve', 'eita', 'sem som', 'balek', 'digga', 'красава']) expect(saySlangLine(line, [undefined, undefined]), line).toBeUndefined();
  });

  it('waits for the language when it is a word elsewhere', () => {
    for (const line of ['boh', 'nan', 'dale', 'wey', '乙', 'oha', 'jsp', 'tkt', 'flw']) expect(saySlangLine(line, [undefined, 'en']), line).toBeUndefined();
    expect(saySlangLine('boh', ['sk', 'it'])).toBeUndefined();
    expect(saySlangLine('boh', [undefined, 'it'])).toEqual({ text: 'non lo so', language: 'it' });
    expect(saySlangLine('nan', ['fr', undefined])).toEqual({ text: 'non', language: 'fr' });
    expect(saySlangLine('bora', [undefined, 'pt-BR'])).toEqual({ text: 'vamos', language: 'pt' });
  });

  it.each([
    ['nel', 'es', 'no'], ['a huevo!', 'es', 'claro que sí!'], ['la neta', 'es', 'la verdad'], ['si we', 'es', 'sí, bro'], ['chale', 'es', 'qué mal'],
    ['salveee', 'pt', 'olá'], ['que resenha', 'pt', 'que engraçado'], ['boa noite tropa', 'pt', 'boa noite, galera'],
    ['gz', 'de', 'Glückwunsch'], ['gn8', 'de', 'gute Nacht'], ['bodenlos', 'de', 'unfassbar schlecht'],
    ['с др!', 'ru', 'с днём рождения!'], ['ку всем', 'ru', 'привет всем'], ['нзч', 'ru', 'не за что'], ['пон', 'ru', 'понятно'], ['лудик', 'ru', 'лудоман'],
    ['beka', 'pl', 'śmieszne'], ['git', 'pl', 'w porządku'], ['rel', 'pl', 'zgadzam się'],
    ['sa', 'tr', 'selamün aleyküm'], ['cnm', 'tr', 'canım'], ['dimi?', 'tr', 'değil mi?'],
  ])('%s on a channel in %s is %s, and as typed on any other', (line, home, plain) => {
    expect(saySlangLine(line, [undefined, home])).toEqual({ text: plain, language: home });
    for (const other of [undefined, 'fr']) expect(saySlangLine(line, [undefined, other]), line).toBeUndefined();
  });

  it('does not read an insult in the letters without their marks', () => {
    for (const line of ['OC', 'oc', 'TSK', 'tsk']) expect(saySlangLine(line, [undefined, 'tr']), line).toBeUndefined();
  });

  it('leaves alone what is as well said of the thing itself', () => {
    for (const [lang, lines] of Object.entries({
      fr: ['la vache', "n'importe quoi", "c'est mort", 'la folie', 'ça rame', 'mitou', 'mtn', 'NTM', 'tg', 'A plus'],
      es: ['que pedo', 'que mamada', 'buenas'],
      pt: ['foda', 'que foda', 'mitou', 'nossa senhora', 'que isso?', 'é brabo', 'brabo', 'tá voando', 'fala tu', 'jogou muito', 'joga muito', 'tá travando'],
      de: ['hdf', 'hängt'], it: ['che culo', 'scarso', 'magari'], tr: ['yok artık', 'helal', 'efsane'], id: ['mantul'], pl: ['elo'], ja: ['うますぎ', 'えぐい'], zh: ['卡了', '绝了', '牛', '菜'], ar: ['يعلق'],
    })) {
      for (const line of lines) expect(saySlangLine(line, [lang, lang]), line).toBeUndefined();
    }
  });

  it('leaves the same words alone inside a sentence', () => {
    for (const line of ['la vache est dans le pré', 'que onda tan grande', 'il est mort', 'constructor', 'hello', '']) expect(saySlangLine(line, ['fr']), line).toBeUndefined();
  });
});

describe('slang words inside a sentence of a known language', () => {
  it.each([
    ['fr', "tkt je suis la demain", "ne t'inquiète pas je suis la demain"],
    ['fr', 'mais tkt pas', "mais ne t'inquiète pas"],
    ['fr', 'tkt pas, je suis la', "ne t'inquiète pas, je suis la"],
    ['fr', 'tkt pas je gère', "ne t'inquiète pas je gère"],
    ['fr', "tkt pas c'est rien", "ne t'inquiète pas c'est rien"],
    ['fr', 'tkt pas mec', "ne t'inquiète pas mec"],
    ['fr', 'tkt pas besoin de ça', "ne t'inquiète pas, pas besoin de ça"],
    ['fr', 'tkt pas grave', "ne t'inquiète pas, pas grave"],
    ['fr', 'Jpp de ce jeu', "je n'en peux plus de ce jeu"],
    ['pt', 'vlw mano boa noite', 'valeu mano boa noite'],
    ['pt-br', 'não vlw a pena', 'não valeu a pena'],
    ['de', 'das ist iwie komisch', 'das ist irgendwie komisch'],
    ['it', 'nn ci credo', 'non ci credo'],
    ['pl', 'to wgl nie działa', 'to w ogóle nie działa'],
  ])('%s: %s', (language, line, plain) => expect(saySlangWords(line, language)).toBe(plain));

  it('takes "tkt pas" before a name or a link, which travel as marks', () => {
    for (const tail of [` ${linkMark(0)}`, ` ${linkMark(0)} !`, linkMark(0)]) {
      expect(saySlangWords(`c'est pas grave tkt pas${tail}`, 'fr'), tail).toBe(`c'est pas grave ne t'inquiète pas${tail}`);
    }
  });

  it('sends a wall of slang as typed rather than past the size limit', () => {
    const wall = 'tkt '.repeat(190).trim();
    expect(saySlangWords(wall, 'fr')).toBe(wall);
  });

  it('leaves another language, names and longer words alone', () => {
    expect(saySlangWords('tkt je suis la', undefined)).toBe('tkt je suis la');
    expect(saySlangWords('nn ci credo', 'fr')).toBe('nn ci credo');
    for (const [lang, line] of [
      ['de', 'mein handy hat nur 50 KB frei'], ['de', 'der boss hat noch 50 KP'], ['de', 'das neue lied von Digga'], ['fr', 'la page jsp ne charge pas'],
      ['es', 'el servidor NTP no responde'], ['pt', 'a BLZ vai lançar outro jogo'], ['pt', 'tenho dor na TMJ'], ['pt', 'moro na SQN 308'],
      ['pt', 'obrigado pelo flw'], ['pt', 'o MDS cortou o auxílio'], ['fr', 'ne te tkt pas pour moi'], ['fr', "j'en jpp"],
    ] as const) expect(saySlangWords(line, lang)).toBe(line);
    for (const line of ['j ai une box dsl chez moi', 'le forfait MTN', 'merci @frr et #jsp', 'le frr_club', 'jppa']) expect(saySlangWords(line, 'fr')).toBe(line);
  });
});

/** Every line is made up. One for each word of the table. */
const IN_FULL: Record<string, [typed: string, sent: string][]> = {
  pt: [
    ['eu tbm quero jogar', 'eu também quero jogar'], ['oq aconteceu com o jogo', 'o que aconteceu com o jogo'],
    ['vou dormir agr', 'vou dormir agora'], ['não consigo jogar hj', 'não consigo jogar hoje'],
    ['esse jogo é mto bom', 'esse jogo é muito bom'], ['vcs viram isso', 'vocês viram isso'],
    ['é vdd ele ganhou', 'é verdade ele ganhou'], ['ele morreu dnv', 'ele morreu de novo'],
    ['tamo junto irmão', 'estamos junto irmão'], ['qm ganhou a partida', 'quem ganhou a partida'],
    ['ngm entendeu nada', 'ninguém entendeu nada'], ['me avisa qnd começar', 'me avisa quando começar'],
    ['que susto krl', 'que susto caralho'], ['carai que jogada', 'caralho que jogada'], ['calma mn', 'calma mano'],
    ['td bem com você', 'tudo bem com você'], ['td bom gente', 'tudo bom gente'], ['td certo por aqui', 'tudo certo por aqui'],
    ['pra que td isso', 'pra que tudo isso'],
    ['que azar do crl', 'que azar do caralho'], ['esse mlk joga bem', 'esse moleque joga bem'], ['os mlks chegaram', 'os moleques chegaram'], ['não entendi nd', 'não entendi nada'],
    ['é bom msm', 'é bom mesmo'], ['tem muita gnt aqui', 'tem muita gente aqui'], ['joga cmg depois', 'joga comigo depois'], ['ele é bom dms', 'ele é bom demais'],
    ['mds que jogada', 'meu Deus que jogada'], ['perdi de novo vsf', 'perdi de novo vai se foder'], ['errei tudo tnc', 'errei tudo vai tomar no cu'], ['que jogo chato pprt', 'que jogo chato sério'],
    ['estranho isso sla', 'estranho isso sei lá'], ['sepa ele volta', 'talvez ele volta'], ['sdds desse jogo', 'saudades desse jogo'], ['ele ganha ctz', 'ele ganha com certeza'],
    ['tem que ter calma tlg', 'tem que ter calma sabe'], ['caramba vei', 'caramba mano'], ['véi que susto', 'mano que susto'], ['kd o sorteio', 'cadê o sorteio'], ['@ana kd tu', '@ana cadê tu'], ['bora jgr hoje', 'bora jogar hoje'],
    ['esse time é brabo', 'esse time é incrível'], ['que resenha boa', 'que diversão boa'], ['esse mapa é paia', 'esse mapa é ruim'], ['bom dia tropa', 'bom dia galera'],
  ],
  es: [
    ['que haces we', 'que haces bro'], ['no entiendo wey', 'no entiendo bro'], ['juega bien kbron', 'juega bien cabrón'], ['que juego de mrd', 'que juego de mierda'], ['que mrda de mapa', 'que mierda de mapa'],
    ['no vale vrg', 'no vale verga'], ['no entiendes ni vrga', 'no entiendes ni verga'], ['ya callate alv', 'ya callate a la verga'], ['me mataste hdp', 'me mataste hijo de puta'], ['ptm que asco', 'joder que asco'],
    ['me asuste ctm', 'me asuste joder'], ['csm que susto', 'joder que susto'], ['que pta suerte', 'que puta suerte'], ['que pto asco', 'que puto asco'], ['nms que asco', 'no lo puedo creer que asco'],
    ['no mames que juego', 'no lo puedo creer que juego'], ['la neta juegas bien', 'la verdad juegas bien'], ['tienes suerte la vdd', 'tienes suerte la verdad'], ['no haces nd', 'no haces nada'], ['creo que gana pero ns', 'creo que gana pero no sé'],
    ['esq no puedo', 'es que no puedo'], ['esque no sirve', 'es que no sirve'], ['no se qn es', 'no se quien es'], ['dsp vuelvo', 'después vuelvo'], ['ps no quiero', 'pues no quiero'], ['ke rico', 'que rico'],
    ['te quedo muy bn', 'te quedo muy bien'], ['gracias tkm', 'gracias te quiero mucho'], ['eres muy manco', 'eres muy noob'],
  ],
  de: [
    ['schon billig eig', 'schon billig eigentlich'], ['was macht der eigtl', 'was macht der eigentlich'], ['was ist jz los', 'was ist jetzt los'], ['jtz wird es gut', 'jetzt wird es gut'],
    ['schade dass ich nd dabei bin', 'schade dass ich nicht dabei bin'], ['ich bin ned da', 'ich bin nicht da'], ['ka wie das geht', 'keine Ahnung wie das geht'], ['kp warum', 'keine Ahnung warum'],
    ['vll morgen', 'vielleicht morgen'], ['das ist wsl besser', 'das ist wahrscheinlich besser'], ['wir spielen zsm', 'wir spielen zusammen'], ['das war da iwo', 'das war da irgendwo'], ['hat iwas gesagt', 'hat irgendwas gesagt'],
    ['weiß das iwer', 'weiß das irgendwer'], ['iwann klappt es', 'irgendwann klappt es'], ['bester Film mmn', 'bester Film meiner Meinung nach'], ['ich hab kb mehr', 'ich hab kein Bock mehr'], ['wasn da los', 'was denn da los'],
    ['gn8 an alle', 'gute Nacht an alle'], ['gz zum Sieg', 'Glückwunsch zum Sieg'], ['digga was machst du', 'Bruder was machst du'], ['diggah hör auf', 'Bruder hör auf'], ['digger lass das', 'Bruder lass das'],
    ['wo ist der bre', 'wo ist der Bruder'], ['geil alda', 'geil Alter'], ['der gewinnt safe', 'der gewinnt sicher'], ['ich freue mich unnormal', 'ich freue mich extrem'],
  ],
  ru: [
    ['это мб он', 'это может быть он'], ['хз что делать', 'не знаю что делать'], ['скок времени', 'сколько времени'], ['а скока осталось', 'а сколько осталось'], ['я ток зашел', 'я только зашел'], ['я тока проснулся', 'я только проснулся'],
    ['это прост шутка', 'это просто шутка'], ['я тож хочу', 'я тоже хочу'], ['эт как понять', 'это как понять'], ['ваще не понял', 'вообще не понял'], ['сча найду', 'сейчас найду'], ['крч я пошел', 'короче я пошел'],
    ['а поч он ушел', 'а почему он ушел'], ['ну лан', 'ну ладно'], ['а пон спасибо', 'а понятно спасибо'], ['всм не хватает', 'в смысле не хватает'], ['включи песню пж', 'включи песню пожалуйста'], ['покажи карту плз', 'покажи карту пожалуйста'],
    ['потише плиз', 'потише пожалуйста'], ['спс за стрим', 'спасибо за стрим'], ['ку как дела', 'привет как дела'], ['дароу всем', 'привет всем'], ['с др брат', 'с днём рождения брат'], ['офк шутка', 'конечно шутка'], ['бтв он прав', 'кстати он прав'],
    ['марины рил не хватает', 'марины реально не хватает'], ['это рофл да', 'это шутка да'], ['он рофлит над нами', 'он шутит над нами'], ['во збс', 'во отлично'], ['ппц как долго', 'пиздец как долго'], ['впадлу вставать', 'лень вставать'],
    ['ну анлак', 'ну невезение'], ['го играть', 'давай играть'], ['новый акк', 'новый аккаунт'], ['скинь в тг', 'скинь в телеграм'], ['это ии пишет', 'это ИИ пишет'], ['я не лудик', 'я не лудоман'], ['опять лудка', 'опять азартная игра'], ['деп сто рублей', 'депозит сто рублей'],
    ['первая катка', 'первая игра'], ['проиграл катку', 'проиграл игру'], ['в этой катке', 'в этой игре'], ['две катки подряд', 'две игры подряд'], ['удачных каток', 'удачных игр'],
  ],
  pl: [
    ['stary dziad beka', 'stary dziad śmieszne'], ['beka z niego', 'śmiech z niego'], ['w sumie rel', 'w sumie zgadzam się'], ['tylko wsm miałem rację', 'tylko w sumie miałem rację'], ['ide jeść zw', 'ide jeść zaraz wracam'],
    ['nwm kto to', 'nie wiem kto to'], ['okurwa co to', 'o kurwa co to'], ['mordo daj spokój', 'stary daj spokój'],
  ],
  fr: [
    ['merci bcp pour le live', 'merci beaucoup pour le live'], ['il joue mtn', 'il joue maintenant'], ['dcp on fait quoi', 'du coup on fait quoi'],
    ['ducoup tu viens', 'du coup tu viens'], ['qd est ce que ça commence', 'quand est ce que ça commence'], ['il est vrm fort', 'il est vraiment fort'],
    ["j'ai pas vu ton msg", "j'ai pas vu ton message"], ['on est trkl ici', 'on est tranquille ici'], ['on peut jouer stv', 'on peut jouer si tu veux'],
    ['jsuis pas là demain', 'je suis pas là demain'], ['jvais manger', 'je vais manger'], ['jcrois que oui', 'je crois que oui'],
    ['jpense que non', 'je pense que non'], ['jveux jouer aussi', 'je veux jouer aussi'], ['jme demande pourquoi', 'je me demande pourquoi'],
    ["en sah c'est bien", "franchement c'est bien"], ['sah quel plaisir', 'franchement quel plaisir'], ["mais t’es sah là", "mais t'es sérieux là"],
    ['salut tt le monde', 'salut tout le monde'], ['il meurt tt le temps', 'il meurt tout le temps'], ['tt ça pour rien', 'tout ça pour rien'],
    ['tt ca pour rien', 'tout ça pour rien'], ['il joue tt seul', 'il joue tout seul'], ['reviens tt de suite', 'reviens tout de suite'],
    ["on verra tt à l'heure", "on verra tout à l'heure"], ["on verra tt a l'heure", "on verra tout à l'heure"], ['tt va bien ici', 'tout va bien ici'],
    ["j'aime pas du tt", "j'aime pas du tout"], ['tqt je gère', "ne t'inquiète pas je gère"], ['tqt pas mec', "ne t'inquiète pas mec"], ['tqt pas grave', "ne t'inquiète pas, pas grave"],
  ],
  nl: [
    ['dat is gwn slecht', 'dat is gewoon slecht'], ['hij wint sws', 'hij wint sowieso'], ['idd dat klopt', 'inderdaad dat klopt'],
    ['wrm doe je dat', 'waarom doe je dat'], ['vgm is hij weg', 'volgens mij is hij weg'], ['wat is dat eig', 'wat is dat eigenlijk'],
    ['pak de auto ipv de fiets', 'pak de auto in plaats van de fiets'], ['kheb geen tijd', 'ik heb geen tijd'],
    ['mooie waggie man', 'mooie auto man'], ['das wel goe gespeeld', 'das wel goed gespeeld'],
  ],
  tr: [
    ['naber knk nasılsın', 'naber kanka nasılsın'], ['ne yaptın amk', 'ne yaptın amına koyayım'], ['olm ne yapıyorsun', 'oğlum ne yapıyorsun'],
    ['adam geliyo dikkat et', 'adam geliyor dikkat et'], ['ne diyo bu adam', 'ne diyor bu adam'], ['burada ne oluyo', 'burada ne oluyor'],
    ['sana bişi soracağım', 'sana bir şey soracağım'], ['Bişi mi oldu', 'bir şey mi oldu'],
    ['tmm geliyorum', 'tamam geliyorum'], ['iyi geceler cnm', 'iyi geceler canım'], ['ne yapıyorsun moruk', 'ne yapıyorsun kanka'],
  ],
  ro: [
    ['ce plm faci acolo', 'ce pula mea faci acolo'], ['nush ce face', 'nu știu ce face'], ['joci foarte bn azi', 'joci foarte bine azi'], ['vino la mn', 'vino la mine'],
  ],
};

/** Written the same in two of the languages: `mn` in Portuguese and Romanian, `bn` in Spanish and Romanian, `vdd` and `nd` in Portuguese and Spanish, `eig` in Dutch and German. */
const SHARED = /(?<!\p{L})(?:mn|bn|vdd|nd|eig)(?!\p{L})/u;

describe('chat spelling, said in full', () => {
  it.each(Object.entries(IN_FULL).flatMap(([lang, lines]) => lines.map(([typed, sent]) => [lang, typed, sent] as const)))('%s: %s', (lang, typed, sent) => {
    expect(saySlangWords(typed, lang)).toBe(sent);
  });

  it('waits for the language: without it, or in another one, the line stays', () => {
    const langs = Object.keys(IN_FULL);
    for (const [lang, lines] of Object.entries(IN_FULL)) {
      for (const [typed] of lines.filter(([line]) => !SHARED.test(line))) {
        expect(saySlangWords(typed, undefined), typed).toBe(typed);
        for (const other of ['en', 'it', 'ca', ...langs.filter((l) => l !== lang)]) expect(saySlangWords(typed, other), `${typed} in ${other}`).toBe(typed);
      }
    }
  });

  it('leaves names, links, numbers and what the same letters also mean', () => {
    for (const [lang, line] of [
      // A company, a bank, a tram: in capitals. A family, a town: with one, inside the sentence.
      ['fr', 'le forfait MTN est cher'], ['fr', 'mon compte à la BCP'], ['fr', 'une Audi TT rouge'], ['fr', 'le film est en DCP'],
      ['pt', 'a família Tamo chegou'], ['pt', 'eu moro em Carai'], ['pt', 'o robô KRL quebrou'], ['nl', 'de Vgm speelt vandaag'], ['ro', 'am vorbit cu Nush ieri'],
      ['pt', 'faltam 5 mn'], ['ro', 'costă 2 bn de euro'], ['ro', 'costă 3 mn'],
      ['fr', 'un mtn dew bien frais'], ['fr', 'mon mtn bike est cassé'], ['fr', 'il y a du msg dans la soupe'], ['fr', 'tous les msg sont lus'],
      ['fr', 'il a un avatar vrm tout neuf'], ['fr', 'envoie le dcp au cinéma'], ['nl', 'de bakkerij (eig. A. Jansen)'],
      ['fr', 'regarde @bcp et #mtn'], ['fr', 'mtn.com est en panne'], ['nl', 'open gwn.txt even'], ['nl', 'typ /idd in de chat'], ['tr', 'knk_35 geldi'], ['nl', 'zet ipv6 uit'],
      // Video game music, a greeting ("noapte bună"), tomorrow ("mâine"), "every good player", a command, an avatar.
      ['nl', 'de vgm van dit spel is mooi'], ['nl', 'mooie vgm hoor'], ['ro', 'noapte bn la toată lumea'], ['ro', 'bn seara tuturor'], ['ro', 'ne vedem mn pe stream'], ['ro', 'pa pe mn'],
      ['pt', 'td bom jogador sabe disso'], ['pt', 'td certo dia ele volta'], ['fr', 'tape !msg dans le chat'], ['fr', 'tape !tqt dans le chat'], ['tr', '!knk yaz'],
      ['fr', 'mon vrm est cassé'], ['fr', 'ton dcp est illisible'],
      // Left out of the table, for a second meaning or for want of a second page: docs/chat-abbreviations.md.
      ['pt', 'aq não funciona'], ['pt', 'td mundo sabe'], ['pt', 'slc que jogo'], ['pt', 'comi paia no almoço'], ['pt', 'ent vamos'],
      ['fr', 'une ref à un film'], ['fr', 'les fdp sont offerts'], ['fr', 'il a fait une dinguerie'], ['fr', 'tt les joueurs'],
      ['tr', 'aq raidi bitti'], ['tr', 'mk oynuyoruz'], ['tr', 'olum var olum'], ['tr', 'yeni bide aldık'], ['tr', 'hb kargo geldi'],
      ['ro', 'vb cu tine'],
      ['pt', 'bom fds pra vocês'], ['ru', 'я так пох на это'], ['tr', 'şampiyon biziz aq'], ['tr', 'yeter artık amq'], ['de', 'das war es net'], ['de', 'spielt hier eig. jemand mit'], ['ru', 'через чип проходит ток'],
      ['ru', 'играл с др людьми'], ['ru', 'играю с др. игроками'], ['de', 'wie viel kp hat der boss'], ['de', 'der boss hat kaum kp übrig'], ['de', 'die datei hat 50 kb'], ['es', 'tengo ps plus'],
      ['pt', 'qual seu melhor kd'], ['pt', 'kd alto demais'], ['ru', 'смотрю ток шоу'], ['ru', 'этот босс прост'], ['ru', 'сколько мб весит игра'], ['ru', 'я на катке упал'],
      ['de', 'Ned Stark ist tot'], ['de', 'ich nutze wsl unter windows'], ['de', 'geh in die safe zone'], ['tr', 'paris sg maçı ne zaman'], ['ru', 'первый лан турнир в году'], ['ru', 'это лан или онлайн'],
      ['es', 'te falta un pto'], ['es', 'el csm es buen anime'], ['es', 'nose que hacer'], ['ru', 'это спирит бб'],
      // The English "we", a console, a port, hit points, a review, an army, private messages, kills to deaths.
      ['es', 'we are the champions amigos'], ['es', 'juego en la ps 5'], ['es', 'tienes ps o xbox'], ['de', 'das ist hier kein safe place'], ['es', 'prefiero xbox que ps'], ['es', 'van 5 pto'], ['es', 'tengo la ns en casa'],
      ['pt', 'vou fazer a resenha do filme'], ['pt', 'a tropa chegou ao quartel'], ['pt', 'a tropa do exército'], ['pt', 'me chama nas dms'], ['pt', 'meu kd é bom'], ['pt', 'o kd 2 dele'], ['pt', 'ele ficou brabo'], ['pt', 'o mds cortou o auxílio'], ['pt', 'veio do nd'],
      ['de', 'der boss hat noch 50 kp'], ['de', 'sie ist ein gold digger'], ['de', 'das geld liegt im safe'], ['de', 'vll. hat er recht'], ['de', 'ich kenne Ned gut'],
      ['ru', 'файл на 50 мб'], ['ru', 'видел в тик ток'], ['ru', 'его ударил ток'], ['ru', 'пошли на каток'], ['ru', 'джони деп хороший актер'], ['ru', 'какой он прост'], ['ru', 'он еб лан'], ['ru', 'это игра в го'],
    ] as const) expect(saySlangWords(line, lang), line).toBe(line);
  });

  // The word stays where it is the thing, and is still said in full right beside.
  it.each([
    ['es', 'ese ctm me mato', 'ese hijo de puta me mato'], ['es', 'vete a la ctm', 'vete a la mierda'], ['es', 'el wey no sabe', 'el güey no sabe'], ['pt', 'tenho ctz disso', 'tenho certeza disso'],
    ['es', 'esta de la ptm', 'esta de la puta madre'], ['pt', 'to tlg mano', 'to ligado mano'], ['ru', 'кто го в кс', 'кто хочет в кс'],
    ['ru', 'го в пермь', 'пошли в пермь'], ['ru', 'сыграл 5 каток', 'сыграл 5 игр'],
    // Serious, after "to be"; "frankly" before what it only strengthens.
    ['fr', 'non mais elle est en sah elle', 'non mais elle est sérieux elle'], ['fr', "attends t'es en sah", "attends t'es sérieux"], ['fr', 'attends t’es en sah ?', 'attends t’es sérieux ?'],
    ['fr', 'jsuis en sah les gars', 'je suis sérieux les gars'], ['fr', 'ils sont pas en sah', 'ils sont pas sérieux'], ['fr', 'tu es en sah là', 'tu es sérieux là'], ['fr', 'je suis en sah', 'je suis sérieux'],
    ['fr', 'il est en sah trop fort', 'il est franchement trop fort'], ['fr', "c'est en sah le meilleur jeu", "c'est franchement le meilleur jeu"], ['fr', 'il est là en sah', 'il est là franchement'],
    // An owner's name follows "eig.": a stop alone ends the sentence.
    ['nl', 'waar is hij eig.', 'waar is hij eigenlijk.'], ['nl', 'ik snap het niet eig...', 'ik snap het niet eigenlijk...'], ['nl', 'wie is dat eig. geen idee', 'wie is dat eigenlijk. geen idee'],
    // "volgens mij" opens or ends what is said, or stands by the verb.
    ['nl', 'tien minuten geleden al vgm', 'tien minuten geleden al volgens mij'], ['nl', 'vgm snapt niemand hier hoe dat moet', 'volgens mij snapt niemand hier hoe dat moet'],
    ['nl', 'Dit was het einde van de tutorial vgm', 'Dit was het einde van de tutorial volgens mij'], ['nl', 'hij is vgm al weg', 'hij is volgens mij al weg'],
    ['nl', 'dat heb je vgm al gedaan', 'dat heb je volgens mij al gedaan'], ['nl', 'nee vgm is dat morgen', 'nee volgens mij is dat morgen'], ['nl', 'hij komt niet meer, vgm', 'hij komt niet meer, volgens mij'],
    ['nl', 'ik ben te moe vgm', 'ik ben te moe volgens mij'], ['nl', 'dat kan niet vgm, maar goed', 'dat kan niet volgens mij, maar goed'], ['nl', 'doet hij niet mee vgm?', 'doet hij niet mee volgens mij?'],
    ['fr', 'ce mec vrm fort', 'ce mec vraiment fort'], ['fr', 'les gens vrm motivés', 'les gens vraiment motivés'], ['fr', 'il est nouveau dcp on aide', 'il est nouveau du coup on aide'],
    ['nl', 'we zijn met 3 ipv 4', 'we zijn met 3 in plaats van 4'], ['nl', 'het kost 5 euro ipv 6 euro', 'het kost 5 euro in plaats van 6 euro'], ['nl', 'twee ipv 4 spelers', 'twee in plaats van 4 spelers'], ['nl', 'neem 10 ipv 40', 'neem 10 in plaats van 40'],
    ['fr', "c'est en sah abusé", "c'est franchement abusé"], ['fr', "c'est en sah pas mal", "c'est franchement pas mal"], ['fr', "c'est en sah mon jeu préféré", "c'est franchement mon jeu préféré"],
    ['nl', 'vgm is mijn internet te traag', 'volgens mij is mijn internet te traag'], ['nl', 'vgm is morgen geen school', 'volgens mij is morgen geen school'], ['nl', 'vgm was Piet er ook', 'volgens mij was Piet er ook'],
    ['nl', 'dat is het einde vgm', 'dat is het einde volgens mij'], ['nl', 'het geluid staat uit vgm', 'het geluid staat uit volgens mij'], ['nl', 'dit is goed genoeg vgm', 'dit is goed genoeg volgens mij'],
    ['nl', 'vgm, hij komt later', 'volgens mij, hij komt later'], ['nl', 'ik heb vgm op vrijdag vrij', 'ik heb volgens mij op vrijdag vrij'], ['nl', 'zij heeft vgm van hem gewonnen', 'zij heeft volgens mij van hem gewonnen'],
    ['nl', 'hij luistert niet vgm', 'hij luistert niet volgens mij'], ['nl', 'die staat op spotify vgm', 'die staat op spotify volgens mij'],
    ['nl', '😂 vgm is hij weg', '😂 volgens mij is hij weg'], ['nl', 'bro vgm is hij weg', 'bro volgens mij is hij weg'], ['nl', 'hahaha vgm is hij weg', 'hahaha volgens mij is hij weg'],
    ['nl', `${linkMark(0)} vgm is hij weg`, `${linkMark(0)} volgens mij is hij weg`], ['nl', `hij is al weg vgm ${linkMark(0)}`, `hij is al weg volgens mij ${linkMark(0)}`], ['nl', 'hij is weg vgm xd', 'hij is weg volgens mij xd'],
    ['nl', 'die ploeg wint vgm vandaag', 'die ploeg wint volgens mij vandaag'], ['nl', 'hij speelt vgm morgen weer', 'hij speelt volgens mij morgen weer'],
    ['fr', 'ça compte bcp pour lui', 'ça compte beaucoup pour lui'], ['fr', 'il compte mtn ses points', 'il compte maintenant ses points'],
    ['fr', 'on est 3 dcp', 'on est 3 du coup'], ['fr', 'on garde les deux dcp', 'on garde les deux du coup'], ['fr', 'il faut le même dcp', 'il faut le même du coup'], ['fr', 'des vrm bons joueurs', 'des vraiment bons joueurs'],
    ['nl', 'wij doen ipv 4 rondes', 'wij doen in plaats van 4 rondes'], ["nl", "met z'n vijven ipv 6", "met z'n vijven in plaats van 6"], ['nl', '5 servers ipv 4', '5 servers in plaats van 4'],
    ['fr', 'le réseau marche mtn', 'le réseau marche maintenant'], ['fr', 'chez moi mtn il pleut', 'chez moi maintenant il pleut'], ['fr', 'chez bcp de gens', 'chez beaucoup de gens'],
  ] as const)('%s, by the words around it: %s', (lang, typed, sent) => {
    expect(saySlangWords(typed, lang)).toBe(sent);
  });

  it.each([
    ['nl', 'de zaak (eig. B. de Boer) is dicht'],
    ['nl', 'ik luister vaak naar vgm in de trein'], ['nl', 'ik zoek nog wat vgm om bij te werken'], ['nl', 'prachtige vgm'], ['nl', 'echt prachtige vgm!'], ['nl', 'ik luister graag vgm'],
    ['nl', 'hij speelt vgm op piano'], ['nl', 'dat is vgm'], ['nl', 'vgm is echt mooi'], ['nl', 'vgm is mijn favoriete genre'], ['nl', 'ik heb vgm op mijn telefoon'], ['nl', 'ik ben gek op vgm'], ['nl', 'ik zet vgm op spotify'], ['nl', 'vgm op spotify is heerlijk'], ['nl', 'vgm is heerlijk'], ['nl', 'vgm is de mooiste muziek'], ['nl', 'jazz, rock, vgm'],
    ['nl', 'ik hou van retro vgm'], ['nl', 'een vgm playlist aanzetten'], ['nl', 'games en vgm'], ['nl', 'ik heb vgm op staan'], ['nl', 'zoek je vgm'],
    ['fr', 'un joli vrm pour la chaîne'], ['fr', 'des vrm en promo'], ['fr', 'les vrm gratuits'], ['fr', 'mes anciens vrm'], ['fr', 'deux nouveaux vrm'], ['fr', 'plusieurs dcp illisibles'], ['fr', 'le nouveau dcp est arrivé'], ['fr', 'mes derniers msg'],
    ['nl', 'zet ipv 6 uit op je router'], ['nl', 'ik heb alleen ipv 4 thuis'], ['nl', 'mijn 2 servers draaien op ipv 6'], ['nl', 'ipv 4 of ipv 6'],
    ['fr', 'mon forfait mtn est fini'], ['fr', 'le réseau mtn rame'], ['fr', 'une carte sim mtn'], ['fr', 'ma carte mtn'], ['fr', 'je suis chez mtn'], ["fr", "l'opérateur mtn"], ['fr', 'mon compte mtn'], ['fr', 'le réseau de mtn'],
    ['fr', 'mon compte bcp est bloqué'],
    // A fried dough.
    ['tr', 'kahvaltıda bişi yedik'], ['tr', 'bişi hamuru nasıl olur'], ['tr', 'peynirli bişi yapıyorum'],
  ] as const)('%s, left as typed, the thing itself: %s', (lang, line) => {
    expect(saySlangWords(line, lang)).toBe(line);
  });

  it('keeps the verb of a glued pronoun', () => {
    expect(saySlangWords('non jme tqt pas', 'fr')).toBe('non je me tqt pas');
    expect(saySlangWords('non jme tkt pas', 'fr')).toBe('non je me tkt pas');
  });

  it('changes none of the ordinary sentences, in any language', () => {
    const lines = Object.values(LANG_CORPUS).flat();
    expect(lines.length).toBe(5040);
    expect(lines.filter((line) => saySlangWords(line, confidentLanguage(line)) !== line)).toEqual([]);
    // Nor when the language is known for sure.
    for (const lang of Object.keys(IN_FULL)) expect(LANG_CORPUS[lang]!.filter((line) => saySlangWords(line, lang) !== line), lang).toEqual([]);
  });
});

// Written by a reader of the engine's answers, not by a native speaker.
describe('Korean typed by its first consonants', () => {
  it.each([
    ['승급 ㅊㅋㅊㅋ!!', '승급 축하해요!!'],
    ['ㅊㅋㅋㅋㅋ', '축하해요ㅋㅋㅋ'],
    ['다들 ㅎㅇ', '다들 안녕하세요'],
    ['ㅎㅇ요', '안녕하세요'],
    ['ㅎㅇ형', '안녕하세요 형'],
    ['형ㅊㅋㅊㅋ', '형 축하해요'],
    ['ㅇㅋ 알겠어', '오케이 알겠어'],
    ['ㄹㅇ임?', '진짜임?'],
    ['ㄹㅇ로 잘함', '진짜로 잘함'],
    ['ㅋㅋㅋㄹㅇ 웃기다', 'ㅋㅋㅋ 진짜 웃기다'],
    ['ㅊㅋ드려요', '축하드려요'],
    ['ㅊㅋ', '축하해요'],
    ['ㅊㅋ!!', '축하해요!!'],
    ['승급 ㅊㅋ해요', '승급 축하해요'],
    ['승급 ㅊㅋ드립니다', '승급 축하드립니다'],
  ])('%s is said in full', (typed, full) => expect(saySlangWords(typed, 'ko')).toBe(full));

  // ㅈㅅ is "sorry" and "suicide". Only these whole lines are an apology: a new one needs a reason that no report of
  // a suicide could share. Read as the pipeline does it: trimmed for the engine, judged on the line as typed.
  const asSent = (line: string): string => saySlangWords(trimForEngine(line), 'ko', false, line);
  it.each([
    ['ㅈㅅ', '죄송합니다'],
    ['ㅈㅅㅈㅅ', '죄송합니다'],
    ['ㅈㅅ합니다', '죄송합니다'],
    ['ㅈㅅ해요', '죄송해요'],
    ['ㅈㅅ해여', '죄송해여'],
    ['ㅈㅅ함', '죄송함'],
    ['ㅈㅅ!!', '죄송합니다!!'],
    ['ㅈㅅㅋㅋ', '죄송합니다ㅋㅋ'],
    ['ㅈㅅ합니다~ ㅎㅎ', '죄송합니다~'],
    ['늦어서 ㅈㅅ', '늦어서 죄송합니다'],
    ['늦어서 ㅈㅅ합니다.', '늦어서 죄송합니다.'],
    ['못해서 ㅈㅅ함', '못해서 죄송함'],
    ['몰라서 ㅈㅅ해요 ㅋㅋ', '몰라서 죄송해요'],
  ])('%s is an apology', (line, full) => expect(asSent(line)).toBe(full));

  it.each([
    '한강에서 ㅈㅅ',
    '집에서 ㅈㅅ함',
    '회사에서 ㅈㅅ함 ㅠㅠ',
    '학교 옥상에서 ㅈㅅ',
    '우울해서 ㅈㅅ함',
    '왕따당해서 ㅈㅅ',
    '빚이 많아서 ㅈㅅ',
    '너무 힘들어서 ㅈㅅ함',
    '유서 ㅈㅅ',
    '경찰서 ㅈㅅ',
    '한강 가서 ㅈㅅ함',
    '약 먹어서 ㅈㅅ',
    '떨어져서 ㅈㅅ',
    '내일 ㅈㅅ합니다',
    '저 오늘 ㅈㅅ합니다',
    '걔 진짜 ㅈㅅ해요?',
    '사람들이 왜 ㅈㅅ해요',
    '학생이 ㅈㅅ해요 ㅠㅠ',
    '요즘 많이 ㅈㅅ합니다',
    '이러다 ㅈㅅ해요',
    'ㅈㅅ?',
    'ㅈㅅ??',
    'ㅈㅅ함?',
    'ㅈㅅ해요?',
    'ㅈㅅ합니까',
    'ㅈㅅㅈㅅ함',
    '걔 ㅈㅅㅈㅅ',
    'ㅋㅋ ㅈㅅ',
    '걔 ㅈㅅㅋㅋ',
    '한강에서 ㅈㅅㅋㅋ',
    'ㅈㅅ했어요',
    'ㅈㅅ한 사람',
    'ㅈㅅ하지마',
    'ㅈㅅ하지 마세요',
    'ㅈㅅ각',
    'ㅈㅅ 마렵다',
    'ㅈㅅ율 1위',
    'ㅈㅅ시도',
    'ㅈㅅ방지',
    'ㅈㅅ충',
    'ㅈㅅ할래',
    'ㅈㅅ하면 안돼',
    '@user1 ㅈㅅ',
    'ㅈㅅ @user1',
    '그래서 ㅈㅅ',
    '그래서 ㅈㅅ함?',
    '걔 ㅈㅅ해여',
    'ㅈㅅ？',
    'ㅈㅅ?!',
    'ㅈㅅㅋㅋ?',
    '늦어서 ㅈㅅ?',
    '취업 못해서 ㅈㅅ함',
    '이유를 몰라서 ㅈㅅ',
    '어제 ㅈㅅ함',
    'ㅈㅅ 💀',
    'ㅈㅅㅠㅠ',
    'ㅈㅅㅈㅅㅈㅅ',
    'ㅈㅅ요',
    '형 ㅈㅅ해요',
    'ㅈㅅ 형',
    'ㅈㅅ 뉴스 봤어',
    'ㅈㅅ https://example.com/a',
    '"ㅈㅅ" 했대',
  ])('%s is never turned into an apology', (line) => {
    expect(asSent(line)).toBe(trimForEngine(line));
    expect(saySlangWords(line, 'ko')).toBe(line);
  });

  // Each has a second meaning that is not for a guess: breasts, "gay" thrown at someone, a woman wanted, panting, chicken, a coarse word.
  it.each([
    'ㄱㅅ', '형 ㄱㅅ', 'ㄱㅅ 크다', 'ㅅㄱ', '오늘도 ㅅㄱ', 'ㅅㄱㅇ', 'ㄱㅇㅇ', '아 ㄱㅇㅇ', '20 ㅇㅈ', 'ㅇㅈ구함', 'ㅇㅈㅇㅈ', '그건 ㅇㅈ', '누나 다리 ㅎㅇㅎㅇ', 'ㅎㅇㅎㅇ', 'ㅎㅇ ㅎㅇ', 'ㅎㅇㅎㅇㅎㅇ',
    'ㅊㅋ 먹고싶다', 'ㅊㅋ하나 시킴', 'ㅊㅋ한마리', 'ㅊㅋ들', '오늘 ㅊㅋ 땡긴다', 'ㅊㅋ 형', '승급 ㅊㅋ', '피자 ㅊㅋ', '양념 ㅊㅋ!', '배달 ㅊㅋㅋㅋ', '시켜먹자 ㅊㅋ', '먹고싶다 ㅊㅋ ㅠㅠ', 'ㅊㅋ?', 'ㅊㅋㅊㅋ?', '승급 ㅊㅋㅊㅋ？', 'ㅊㅋ드려요?', 'ㅁㅊ', 'ㅁㅊㄷ', '와 ㅁㅊ',
  ])('%s stays as typed, it has two meanings', (line) => {
    expect(saySlangWords(line, 'ko')).toBe(line);
    expect(asSent(line)).toBe(trimForEngine(line));
    expect(saySlangLine(line, ['ko'])).toBeUndefined();
  });

  it.each(['ㅇㅈ', 'ㅇㅈ?', 'ㅋㅋㅊㅋㅋ', 'ㅋㅋㅎㅇㅋㅋ', 'ㅇㅇㅋㅋ', 'ㅂㅅㄱ', 'ㅈㅅㅂ', '@ㄱㅅ 안녕', '#ㄱㅅ', '!ㅊㅋ 해봐', 'ㄱㅅ_fan', 'ㅇㄷ', 'ㅇㅇ 맞아', '한판 더 ㄱㄱ'])(
    '%s stays as typed',
    (line) => expect(saySlangWords(line, 'ko')).toBe(line),
  );

  it('is read in Korean only', () => expect(saySlangWords('ㄱㅅ bro', 'en')).toBe('ㄱㅅ bro'));
});

describe('Japanese and Korean chat lines, said plainly', () => {
  it.each([
    ['おつです', 'お疲れ様です', 'ja'],
    ['おつwww', 'お疲れ様www', 'ja'],
    ['やばｗｗ', 'やばいｗｗ', 'ja'],
    ['こんちゃー！', 'こんにちは！', 'ja'],
    ['それは草ｗ', 'それは笑えるｗ', 'ja'],
    ['킹받네ㅋㅋㅋ', '열받네ㅋㅋㅋ', 'ko'],
    ['갑분싸', '갑자기 분위기 싸해졌네', 'ko'],
  ])('%s', (typed, plain, language) => {
    expect(saySlangLine(typed, [])).toEqual({ text: plain, language });
  });

  it.each(['草を刈る', '草原', 'おけら', 'やばたん', 'おつまみ', 'わこつさん', '수고비', 'eww', 'ww', 'お茶'])('%s stays as typed', (line) =>
    expect(saySlangLine(line, ['ja'])).toBeUndefined(),
  );
});

describe('an English abbreviation that is a word elsewhere, alone on a line', () => {
  it('is read on an English channel', () => {
    for (const [line, plain] of [['ty', 'thank you'], ['np', 'no problem'], ['gn', 'good night'], ['hru?', 'how are you?'], ['ffs', "for fuck's sake"], ['ily', 'I love you']] as const) {
      expect(saySlangLine(line, [undefined, 'en']), line).toEqual({ text: plain, language: 'en' });
    }
  });

  it('is left alone on any other, or on none', () => {
    for (const [line, home] of [['ty', 'cs'], ['ty', 'pl'], ['np', 'pl'], ['np', 'tr'], ['hru', 'cs'], ['hru', 'sk'], ['kys', 'da'], ['gn', 'es'], ['wsp', 'es'], ['tmr', 'es'], ['ong', 'vi'], ['ffs', 'it'], ['fml', 'pt'], ['ily', 'hu'], ['jk', 'ja'], ['ty', undefined]] as const) {
      expect(saySlangLine(line, [undefined, home]), `${line} ${home}`).toBeUndefined();
    }
    // A line known to be Czech, on an English channel.
    expect(saySlangLine('ty', ['cs', 'en'])).toBeUndefined();
    // "my ig" is Instagram, and so may "ig" be alone.
    for (const line of ['ig', 'np?', '#ftw', '!gn']) expect(saySlangLine(line, [undefined, 'en']), line).toBeUndefined();
  });
});

describe('ordinary sentences the chat slang must not touch', () => {
  // Read in Tatoeba and film subtitles, in each language.
  it.each([
    ['ru', ['Как сде\u0301лать мно\u0301го присоедине\u0301ний?', 'Я сыграю с вами в го.', 'игра го очень популярна', '24 го августа', 'Ответ прост.', 'Мой план был прост.', 'Английский прост в изучении.', 'я не прост в общении', 'Провода проводят ток.', 'Подождите, я выключу ток.', 'источника тока на его зажимах', 'двигатель постоянного тока сгорел', 'надо измерить силу тока', 'размер файла в мб', 'на катке играет музыка', 'ходишь по катку', 'ни че го, а экзита нет', 'патшасы деп неге жазган']],
    ['de', ['Das ist unnormal, so viel zu essen.', 'Du bist doch unnormal oder was?', 'Jetzt hab i ka Zeit!', 'hab ka lust', 'eigtl. hast du recht', 'grösse in kb angeben']],
    ['es', ['Perdió una mano en un accidente y se quedó manco.', 'un espadachín tuerto y manco', 'juegos para ps', 'juego con ps', 'Volvé a la moto nms', 'No deja nms']],
    ['vi', ['Xin chờ một chút.'.normalize('NFD'), 'Tôi sắp chết rồi.'.normalize('NFD'), 'dùng chiêu r đi'.normalize('NFD'), 'Tôi có thể ăn bít tết', 'cửa sổ bị bít lại', 'bít tất đâu rồi', 'tuyết lở đã bít mất đường hầm', 'Hong Kong là một nơi nhỏ', 'cá hong khói', 'hong cho khô', 'tối thui về đêm', 'đen thui', 'rạch ròi', 'Xử vụ Bang Illinois v. Smith', 'theo thứ tự a b c']],
    ['ko', ['방종한 생활에 젊음을 허비했으니', '탐욕과 방종으로 가득 차 있다', '방종과 음탕']],
    ['zh', ['你是雅各布豪泽.']],
    ['pt', ['Eu não culpo Tom por estar brabo.', 'Ele parecia muito brabo, não?', 'No meio desta tropa?', 'Tropa 10, presente']],
    ['pl', ['artykuły o zw. zawodowym']],
    ['tr', ['Şu moruk çok yavaş', 'bir moruk geldi', 'bende 3 asas sg dönüyorum', 'torbacı sg de farmda']],
  ])('%s', (lang, lines) => {
    for (const line of lines) expect(saySlangWords(line, lang), line).toBe(line);
  });

  it('fits the words around it', () => {
    for (const [lang, typed, sent] of [
      ['pt', 'vai tnc mano', 'vai tomar no cu mano'], ['pt', 'vai vsf', 'vai se foder'], ['pt', 'errei tudo tnc', 'errei tudo vai tomar no cu'],
      ['pt', 'ele ganha com ctz', 'ele ganha com certeza'], ['pt', 'tenho a ctz disso', 'tenho a certeza disso'],
      ['pl', 'beka ze mnie', 'śmiech ze mnie'], ['pl', 'niezła beka była', 'niezła zabawa była'], ['pl', 'ale beka', 'ale śmieszne'],
      ['es', 'esos ctm me mataron', 'esos hijos de puta me mataron'], ['es', 'los wey no saben', 'los güeyes no saben'], ['es', 'ese wey', 'ese güey'],
    ] as const) expect(saySlangWords(typed, lang), typed).toBe(sent);
    expect(saySlangWords('ned stark ist tot', 'de', true)).toBe('ned stark ist tot');
  });

  it('still reads the slang beside them', () => {
    for (const [lang, typed, sent] of [
      ['ru', 'го катку', 'давай игру'], ['ru', 'я прост не понял', 'я просто не понял'], ['ru', 'прост забей', 'просто забей'], ['ru', 'ток не умирай', 'только не умирай'], ['ru', 'в этой катке', 'в этой игре'],
      ['vi', 'k bít nx', 'k biết nữa'], ['vi', 'vui thui', 'vui thôi'], ['vi', 'xong ròi', 'xong rồi'], ['vi', 'hong có đâu', 'không có đâu'], ['vi', 'đẹp v', 'đẹp vậy'],
      ['ko', '오늘 방종한다', '오늘 방송 종료한다'], ['ko', '방종 언제', '방송 종료 언제'],
      ['de', 'das war unnormal gut', 'das war extrem gut'], ['de', 'ka was er macht', 'keine Ahnung was er macht'],
      ['es', 'eres muy manco', 'eres muy noob'], ['es', 'ay nms we', 'ay no lo puedo creer bro'], ['ru', 'закинул деп', 'закинул депозит'], ['pt', 'esse jogo é brabo', 'esse jogo é incrível'], ['tr', 'naber moruk', 'naber kanka'],
    ] as const) expect(saySlangWords(typed, lang), typed).toBe(sent);
  });
});

it('reads slang beside an emoji made of several characters', () => {
  expect(saySlangLine('jpp \u2764\uFE0F', ['fr'])?.text).toBe(saySlangLine('jpp \u{1F602}', ['fr'])!.text.replace('\u{1F602}', '\u2764\uFE0F'));
});
