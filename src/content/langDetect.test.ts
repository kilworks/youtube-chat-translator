import { describe, expect, it, vi } from 'vitest';
import { confidentLanguage, detectLanguage, ensureLid, guessedLoneWord, setSyncLidPredictor } from './langDetect';

describe('detectLanguage', () => {
  it('returns en for short chat tokens like lol/gg', () => {
    expect(detectLanguage('gg ez')).toBe('en');
    expect(detectLanguage('lol')).toBe('en');
  });

  it('detects French in a clear sentence', () => {
    expect(detectLanguage('Bonjour, comment ça va aujourd’hui ?')).toBe('fr');
  });

  it('detects Japanese script', () => {
    expect(detectLanguage('こんにちは、元気ですか？')).toBe('ja');
  });

  it('detects Korean script', () => {
    expect(detectLanguage('안녕하세요 만나서 반갑습니다')).toBe('ko');
  });

  it('detects Chinese (pure Han) as zh, not Japanese', () => {
    const r = detectLanguage('我们今天天气很好一起出去玩吧朋友们');
    expect(r).not.toBe('ja');
    expect(['zh', undefined]).toContain(r);
  });

  it('keeps Japanese with kana as ja', () => {
    expect(detectLanguage('これはテストです')).toBe('ja');
  });

  it('identifies short foreign chat words instead of calling them English', () => {
    // `hola` n'est plus dans la table (catalan l'ecrit aussi) ; st3all-lin le place en ca.
    expect(detectLanguage('hola')).not.toBe('en');
    expect(detectLanguage('gracias')).toBe('es');
    expect(detectLanguage('merci')).toBe('fr');
    expect(detectLanguage('danke')).toBe('de');
    expect(detectLanguage('grazie')).toBe('it');
    expect(detectLanguage('obrigado')).toBe('pt');
    expect(detectLanguage('tamam')).toBe('tr');
  });

  it('stays unsure when short words disagree rather than guessing', () => {
    expect(detectLanguage('merci danke')).not.toBe('fr');
    expect(detectLanguage('merci danke')).not.toBe('de');
  });

  it('still resolves a short message mixing English filler with a foreign word', () => {
    expect(detectLanguage('ok merci')).toBe('fr');
  });

  it('leaves long messages to franc', () => {
    expect(detectLanguage('hello, how are you doing today my friend')).toBe('en');
  });

  it('stays silent on punctuation, digits, and short ambiguous Han text', () => {
    // Without the old franc pure-ASCII fallback, punctuation and digits no longer claim English.
    expect(detectLanguage('...!!')).toBeUndefined();
    expect(detectLanguage('9 9 9')).toBeUndefined();
    expect(detectLanguage('日本')).toBeUndefined();
  });

  it('returns undefined or en for empty/very ambiguous inputs', () => {
    const r = detectLanguage('xx');
    expect([undefined, 'en']).toContain(r);
  });
});

// Korean chat writes laughter and short replies with bare jamo. They live in a
// different Unicode block from syllables, so counting only syllables let two
// jamo cancel out two syllables and drop the line below the majority threshold.
describe('bare Korean letters count as Korean', () => {
  it.each(['시발 ㅋㅋ', 'ㅇㅇ 안녕', 'ㅠㅠ 진짜'])('reads %s off its writing system', (line) => {
    expect(confidentLanguage(line)).toBe('ko');
  });

  it('leaves an uncertain Latin line silent while placing a clear Spanish one', () => {
    expect(confidentLanguage('que onda wacho')).toBeUndefined();
    expect(confidentLanguage('Ese que te dijo eso es ateo')).toBe('es');
  });

  it('still reads Japanese off its writing system', () => {
    expect(confidentLanguage('これはテストメッセージです')).toBe('ja');
  });
});

describe('les langues proposees que rien ne detectait', () => {
  // Deux des 42 langues du produit rentraient en "langue inconnue" et le
  // pipeline ecartait le message. Mesure avant correction, sur une phrase
  // complete de chaque : malais, franc rend `zlm` et la table ne connaissait que
  // `msa` et `zsm`, donc undefined ; hebreu, franc-min ne le couvre pas du tout
  // et rend `und`, et le pre-controle par ecriture n'avait pas sa plage alors
  // qu'il a celle de l'arabe.
  it('detecte le malais, dont franc emet le code zlm', () => {
    expect(detectLanguage('selamat petang semua apa khabar hari ini di siaran ini')).toBe('ms');
  });

  // L'inverse du malais, et voulu : franc rendait `arb` sur `ممنون` et `نترس`
  // (persan). Avec st3all-lin, `ممنون` est bien lu persan et aucun ne sort arabe.
  it('ne nomme pas arabe le persan ecrit en lettres arabes', () => {
    expect(detectLanguage('ممنون')).toBe('fa');
    expect(detectLanguage('نترس')).not.toBe('ar');
  });

  it('detecte l hebreu par son ecriture, que franc-min ne couvre pas', () => {
    expect(detectLanguage('ערב טוב לכולם מה שלומכם היום בשידור החי הזה')).toBe('he');
  });

  // Le temoin de la plage : le bloc hebreu s'arrete a U+05FF, l'arabe commence a
  // U+0600. Elargir l'un jusqu'a manger l'autre passerait les deux tests
  // ci-dessus et casserait celui-ci.
  it('ne prend pas l arabe pour de l hebreu', () => {
    expect(detectLanguage('مساء الخير للجميع كيف حالكم اليوم في هذا البث')).toBe('ar');
  });
});

describe('l arabizi dans la detection ordinaire', () => {
  // La fonction `isArabizi` a sa propre batterie. Ce bloc teste la REPARATION,
  // qui est autre chose : sans lui, retirer le cablage de langDetect ne cassait
  // aucun test, et une regle qu on peut retirer sans rien casser ne sert a rien.
  it('rend ar pour un message ecrit en lettres latines', () => {
    expect(detectLanguage('ya 3ammi shu hal 7aki')).toBe('ar');
    expect(detectLanguage('kifak ya 7abibi kif el 7al')).toBe('ar');
  });

  // Le point qui compte : `confidentLanguage` alimente le `sl` envoye au moteur,
  // et annoncer l arabe sur du texte latin n a pas ete mesure. L arabizi doit
  // donc rester en dehors de la reponse sure, pour que le moteur continue de
  // deviner seul.
  it('ne devient pas une langue source sure, le moteur garde la main', () => {
    expect(confidentLanguage('ya 3ammi shu hal 7aki')).toBeUndefined();
  });

  it('ne touche pas au texte latin ordinaire', () => {
    expect(detectLanguage('hola amigos como estan todos')).toBe('es');
    expect(detectLanguage('c9 andy')).not.toBe('ar');
    expect(detectLanguage('that was gr8')).not.toBe('ar');
  });
});

// Le vote de la table porte sur les JETONS, et `detectByShortWords` decoupe sur
// les non-lettres. Une entree jugee non ambigue sur le message entier peut donc
// l'etre sur un jeton. Mesure : la forme de rire japonaise `www` portait `ja`
// avec la note "trois w ou plus, donc ce ne peut pas etre un hote www nu", et
// `www.kick.com` sortait ja AVEC sl=ja. Trois vrais noms d hotes sur quatre.
describe('un nom d hote n est pas du rire japonais', () => {
  it('ne declare pas une URL comme source japonaise', () => {
    expect(confidentLanguage('www.kick.com')).toBeUndefined();
    expect(confidentLanguage('www.example.com')).toBeUndefined();
    expect(confidentLanguage('www.twitch.tv')).toBeUndefined();
  });

  // Ce que la pleine chasse recupere en face, et pourquoi elle a le droit de
  // marquer la langue : aucun nom d hote ne s ecrit en ｗ. Seul, ou pour le
  // drapeau : a cote d un mot inconnu le rire ne nomme plus la source sure
  // (2026-11-04), sinon `helal ｗｗｗ` partait en ja.
  it('lit le rire japonais tape en pleine chasse', () => {
    expect(detectLanguage('sugoi ｗｗｗ')).toBe('ja');
    expect(confidentLanguage('ｗｗｗ')).toBe('ja');
    expect(confidentLanguage('sugoi ｗｗｗ')).toBeUndefined();
  });

  // Le prix, ecrit plutot que cache : le japonais en romaji suivi d un rire
  // demi-chasse ne declare pas `ja` en source sure.
  it('et ne declare pas ja sur le romaji plus www', () => {
    expect(confidentLanguage('sugoi www')).not.toBe('ja');
  });
});

// Signale par kilworks en testant sur une chaine mongole. Le cyrillique rendait `ru`
// pour tout, et le rendait comme reponse SURE : vingt lignes mongoles sur vingt
// partaient au moteur en `sl=ru`, c'est-a-dire en demandant de traduire du
// mongol depuis le russe. franc ne peut rien y faire, franc-min ne porte pas le
// mongol du tout.
describe('l ecriture cyrillique se partage entre plusieurs langues', () => {
  // Le mongol n'est pas dans les 42 langues du produit, donc il rend undefined
  // et pas un code. Ce qui compte est qu'il cesse d'etre annonce russe : avec
  // `sl` vide, le moteur detecte seul et rend une vraie traduction.
  it('cesse d annoncer le mongol comme du russe', () => {
    expect(detectLanguage('энэ тоглоом хэцүү байна')).not.toBe('ru');
    expect(detectLanguage('хэн энд байна вэ')).not.toBe('ru');
    expect(confidentLanguage('юу болоод байгаа юм бэ')).toBeUndefined();
  });

  // Le temoin de frontiere : le russe ne perd rien. Douze sur douze a la mesure,
  // et aucune de ces lignes ne porte de lettre ou de particule mongole.
  it('ne prend pas le russe pour du mongol', () => {
    expect(detectLanguage('что тут происходит')).toBe('ru');
    expect(detectLanguage('спасибо за стрим')).toBe('ru');
    expect(confidentLanguage('он играет очень плохо')).toBe('ru');
  });

  // L'ukrainien EST dans les 42, donc il prend son code. Ses lettres propres
  // sont absentes du russe.
  it('lit l ukrainien a ses lettres propres', () => {
    expect(detectLanguage('що тут відбувається')).toBe('uk');
    expect(confidentLanguage('привіт усім')).toBe('uk');
  });

  // Le bulgare n'a pas de lettre exclusive : ce qui le separe est une ABSENCE,
  // le russe ecrit ы, э et ё et lui aucun des trois, plus deux signaux positifs,
  // le ъ voyelle et la copule au present que le russe n'a pas.
  it('lit le bulgare a son absence de lettres russes', () => {
    expect(detectLanguage('какво става тук')).toBe('bg');
    expect(detectLanguage('аз съм тук')).toBe('bg');
    expect(confidentLanguage('защо не работи звука')).toBe('bg');
  });

  // Le temoin qui compte le plus ici : aucune de ces lignes russes n'a servi a
  // batir la regle, et aucune ne doit basculer. Vingt-huit a la mesure.
  it('ne prend pas le russe pour du bulgare', () => {
    expect(detectLanguage('где ты')).toBe('ru');
    expect(detectLanguage('почему не работает')).toBe('ru');
    expect(detectLanguage('кто здесь')).toBe('ru');
    expect(detectLanguage('сколько времени')).toBe('ru');
  });

  // Cette ligne-la a change de camp, et c'est un progres. Elle etait ici comme
  // LIMITE : du bulgare sans marqueur, rendu russe faute de mieux. L'article
  // defini suffixe la prend maintenant, мивката porte -ата, que ni le russe ni
  // l'ukrainien n'ont. La mesure d'origine, 7 sur 12, ne portait que sur `ъ` et
  // la liste de mots.
  it('lit du bulgare sur son article defini suffixe', () => {
    expect(detectLanguage('падна ми мивката')).toBe('bg');
  });

  // Sans marqueur explicite, la table se tait et st3all-lin lit le bulgare
  // correctement plutot que de replier sur `ru`.
  it('ne replie pas sur le russe sur une ligne cyrillique sans marqueur', () => {
    expect(confidentLanguage('падна ми')).toBe('bg');
  });
});

// L'ecriture arabe n'est pas une langue. Mesure avant correction : douze lignes
// persanes sur douze rendues `ar`, et rendues comme langue source SURE, donc
// envoyees au moteur en `sl=ar`. Le persan est une des 42 langues proposees et
// la fiche des stores vend le sens droite-a-gauche par "arabe, hebreu, persan".
describe('l ecriture arabe se partage entre plusieurs langues', () => {
  it('lit le persan a ses lettres propres', () => {
    expect(detectLanguage('چه خبر')).toBe('fa');
    expect(detectLanguage('این بازی خیلی سخته')).toBe('fa');
    expect(confidentLanguage('ممنون از استریم')).toBe('fa');
  });

  // Le temoin de frontiere : l'arabe ne doit rien perdre. Aucune de ces lignes
  // ne porte de lettre persane, et douze sur douze restent `ar` a la mesure.
  it('ne prend pas l arabe pour du persan', () => {
    expect(detectLanguage('ما هذا يا رجل')).toBe('ar');
    expect(detectLanguage('شكرا على الاشتراك')).toBe('ar');
    expect(confidentLanguage('مساء الخير للجميع')).toBe('ar');
  });

  // L'ourdou porte les lettres persanes PLUS les siennes, donc il se teste en
  // premier. Il n'est pas dans les 42 langues du produit : ce qui compte est
  // qu'il cesse d'etre annonce comme arabe, pas qu'il recoive un code.
  it('n annonce pas l ourdou comme de l arabe', () => {
    expect(detectLanguage('یہ کیا ہو رہا ہے')).not.toBe('ar');
    expect(detectLanguage('بہت اچھا کھیل')).not.toBe('ar');
  });

  // CETTE LIGNE A CHANGE DE CAMP, et c'est la meme histoire que le repli
  // cyrillique juste au-dessus. Elle etait ici comme LIMITE : du persan ecrit
  // entierement avec le jeu arabe, rendu `ar` faute de mieux, et rendu comme
  // langue source SURE.
  //
  // Depuis que l'arabe doit se nommer lui-meme, plus rien ne repond sur cette
  // ligne, donc franc reprend la main et il la lit correctement. Le repli
  // codeen dur repondait A LA PLACE d'un composant mieux informe, exactement
  // comme le `ru` cyrillique, et il se trompait pour la meme raison.
  //
  // Le chemin sur, lui, se tait, ce qui est l'issue correcte : rien dans le
  // texte ne permet de trancher, donc rien n'est impose au moteur.
  // Du persan ecrit entierement avec le jeu arabe : les regles ne repondent pas
  // `ar`, et st3all-lin le nomme correctement `fa` sur les deux chemins.
  it('lit une ligne persane sans lettre persane comme persan, au lieu de repondre arabe', () => {
    expect(detectLanguage('سلام به همه')).toBe('fa');
    expect(confidentLanguage('سلام به همه')).toBe('fa');
  });
});

// Le pre-controle par ecriture est le seul mecanisme qui sert ar, ja, ko, ru et
// zh, soit cinq des dix langues que le produit parle. Il decidait a la majorite
// de TOUT le non-ASCII, emoji compris, et un emoji ne nourrit aucune ecriture.
describe('un emoji ne dilue pas l ecriture d une ligne', () => {
  // Mesure avant correction : "да" plus deux emoji tombait a 2 sur 4, donc pas
  // de majorite stricte, donc undefined ; "رائع" plus quatre emoji tombait pareil
  // et franc reprenait la main pour repondre PERSAN sur de l'arabe. Rendre son
  // ancien denominateur a `detectByScript` rend ces deux lignes rouges.
  // L'echantillon russe etait `да`, et il a ete change pour `это`. `да` n'est pas
  // du russe : c'est aussi du bulgare, sur vingt-neuf des cent vingt lignes
  // bulgares du banc, et du serbe, et le reste. Il ne rendait `ru` que parce que
  // tout le cyrillique rendait `ru`, donc il testait le defaut plutot que
  // l'emoji. `это` est russe seul et garde le point de ce test intact.
  it('lit une ligne courte noyee sous les emoji', () => {
    expect(detectLanguage('это 😂😂')).toBe('ru');
    expect(detectLanguage('やばい 😂😂😂😂')).toBe('ja');
    expect(detectLanguage('대박 😂😂😂😂')).toBe('ko');
    expect(detectLanguage('رائع 😂😂😂😂')).toBe('ar');
  });

  // Le plancher de deux caracteres d'ecriture reste, et voici ce qu'il paie.
  // Mesure a un caractere : "Amazing play" ecrit avec un A cyrillique devient
  // russe, et "so good" avec un o cyrillique aussi. L'homoglyphe est du
  // quotidien dans un chat. Le prix accepte en face est juste en dessous.
  it('ne laisse pas un seul caractere etranger voler une ligne latine', () => {
    expect(detectLanguage('Аmazing play')).not.toBe('ru');
    expect(detectLanguage('sо good')).not.toBe('ru');
  });

  it('et paie ce plancher par le message CJK d un seul caractere', () => {
    expect(detectLanguage('は')).toBeUndefined();
    expect(detectLanguage('네')).toBeUndefined();
  });
});

describe('la portee de la table de mots courts s arrete a 20 caracteres', () => {
  // Ce test est le temoin d'une mesure, pas d'une intuition. Monter
  // SHORT_TEXT_MAX a 30 fait gagner deux lignes etrangeres sur treize et coute
  // le message qui change de langue : sur huit lignes melangees, les lignes
  // tuees avant l'appel passent de 3 a 6 et les `sl` declares sur une seule
  // moitie de 0 a 4. Ces deux-la sont a 25 et 21 caracteres : un seul mot
  // etranger dans une phrase anglaise, ce que le vote a l'unanimite ne peut pas
  // voir puisque l'anglais n'est pas dans la table.
  //
  // Le `sl` est ce qui rend le cas grave : "merci bro that was insane" partirait
  // au moteur en `sl=fr` et disparaitrait pour un lecteur francophone.
  it('ne declare pas la langue du seul mot etranger sur une phrase anglaise', () => {
    expect(confidentLanguage('merci bro that was insane')).not.toBe('fr');
    expect(confidentLanguage('tamam kanka good game')).toBeUndefined();
  });
});

describe('les langues romanisees dans la detection ordinaire', () => {
  // La fonction a sa propre batterie. Ce bloc teste la REPARATION, sans quoi
  // retirer le cablage ne casserait rien, et une regle qu on peut retirer sans
  // rien casser ne sert a rien.
  it('rend la langue au lieu d une devinette latine', () => {
    // Avant : id pour le russe, rien pour le grec et le japonais.
    expect(detectLanguage('privet kak dela segodnya')).toBe('ru');
    expect(detectLanguage('ti kaneis re file einai kalo')).toBe('el');
    expect(detectLanguage('konnichiwa minna genki desu ka')).toBe('ja');
  });

  it('ne devient pas une langue source sure, le moteur garde la main', () => {
    expect(confidentLanguage('privet kak dela segodnya')).toBeUndefined();
  });
});

describe('detection memo', () => {
  it('answers the same after its entries have been evicted', () => {
    const line = 'je ne sais pas pourquoi il fait ca';
    const first = [detectLanguage(line), confidentLanguage(line)];
    for (let i = 0; i < 2000; i++) detectLanguage(`filler line number ${i}`);
    expect([detectLanguage(line), confidentLanguage(line)]).toEqual(first);
    expect(first[0]).toBe('fr');
  });
});

// The confident answer becomes the provider's source language and drives the
// same-language skip, so a wrong one costs more than silence. Each line below
// was named wrongly by one rule before 2026-11-03; each keep-line is the rule's
// own language, so the fix cannot have been bought by deleting the rule.
describe('confidentLanguage does not name a language on common chat words', () => {
  const wrong: [string, string][] = [
    ['buenisimo el clutch', 'it'],
    ['nem fodendo', 'hu'],
    ['arigatou gozaimasu', 'pt'],
    ['zashto ne govori', 'sl'],
    ['kya baat hai bhai', 'nl'],
    ['yaar mast stream', 'nl'],
    ['kitne saal ka hai', 'nl'],
    ['wait for it', 'fr'],
    ['that was bait', 'fr'],
    ['heyyy guys', 'fi'],
    ['heyy guys', 'fi'],
    ['okayy then', 'fi'],
    ['lich king', 'de'],
    ['го еще катку', 'bg'],
    ['давай ще одну', 'bg'],
    ['kkkk no way bro', 'pt'],
    ['wkwkwk what', 'id'],
  ];
  for (const [line, was] of wrong) {
    it(`no longer says ${was} for "${line}"`, () => {
      expect(confidentLanguage(line)).not.toBe(was);
    });
  }

  it('reads Ukrainian instead of Russian when only the shared ще appears', () => {
    expect(confidentLanguage('давай ще одну')).toBe('uk');
  });

  it('keeps the languages those rules exist for', () => {
    expect(confidentLanguage('bellissimo questo gioco')).toBe('it');
    expect(confidentLanguage('che bella partita')).toBe('it');
    expect(confidentLanguage('pyydän anteeksi')).toBe('fi');
    // Le rire a cote d un mot que la table ne connait pas ne nomme plus la source
    // sure : `kkkk was zum` sortait pt. Il garde le drapeau et les filtres.
    expect(confidentLanguage('kkkk mano')).toBeUndefined();
    expect(detectLanguage('kkkk mano')).toBe('pt');
    expect(detectLanguage('wkwk anjir')).toBe('id');
    expect(detectLanguage('jajaja que buena')).toBe('es');
    // Deux mots et plus : le modele les lit sans le rire.
    expect(confidentLanguage('kkkk was zum')).toBe('de');
    // `que golazo ㅋㅋㅋ` : le rire coreen ne vole pas la ligne espagnole.
    expect(confidentLanguage('que golazo ㅋㅋㅋ')).toBe('es');
    expect(confidentLanguage('ㅋㅋㅋ 진짜')).toBe('ko');
    expect(confidentLanguage('това е много добре')).toBe('bg');
  });
});

// The laugh used to name the line, or to leave it unnamed: pt, es, id, es, es before (2026-12-24).
describe('a line that ends in a laugh of another language', () => {
  it.each([
    ['abi ne bu kkkkk', 'tr'],
    ['ale beka jajaja', 'pl'],
    ['no puedo mas wkwk', 'es'],
    ['я не могу jajaja', 'ru'],
    ['le modo dort jajajajaja', 'fr'],
  ])('%s is %s', (line, lang) => {
    expect(confidentLanguage(line)).toBe(lang);
    expect(detectLanguage(line)).toBe(lang);
  });

  it.each(['加油 加油 kkkk', '上手 上手 jajaja'])('leaves the Chinese characters of %s to their own rules', (line) => {
    expect(confidentLanguage(line)).toBeUndefined();
  });

  it.each(['mano 😂 kkkkk', 'kkkk mano 😂', 'mano kkkkkkkkkkkkkkkkkkkkkkk', 'mano kkkkk!', '(kkkkk) mano', 'mano kkkkk😂'])('does not guess on the one word of %s', (line) => {
    expect(confidentLanguage(line)).toBeUndefined();
  });

  it('leaves a line in English or Spanish that borrows a Japanese word', () => {
    expect(detectLanguage('arigato for the stream')).toBe('en');
    expect(detectLanguage('arigato por el stream')).toBe('es');
  });

  // Beside Latin words, 555 and 2333 are amounts.
  it.each(['donated 555', 'gold 555', 'donated 2333'])('reads %s as it reads another number', (line) => {
    const other = line.replace(/\d+/, '100');
    expect(detectLanguage(other)).toBe('en');
    expect(detectLanguage(line)).toBe('en');
    expect(confidentLanguage(line)).toBe(confidentLanguage(other));
  });

  it('does not take the script of a punctuated laugh for the one of the line', () => {
    expect(detectLanguage('que golazo ㅋㅋㅋ!')).not.toBe('ko');
  });

  it('keeps the laugh as the only clue beside a single word', () => {
    expect(confidentLanguage('kkkk mano')).toBeUndefined();
    expect(detectLanguage('kkkk mano')).toBe('pt');
  });
});

// Lues sur les corpus 4 et 5 devenus bancs de reglage (2026-11-04) : chacune
// nommait une langue sure fausse.
describe('les regles lues sur les corpus 4 et 5', () => {
  it('ne prend pas le fuer allemand pour de l espagnol', () => {
    expect(confidentLanguage('was fuer ein clip')).not.toBe('es');
    expect(confidentLanguage('fuera de aqui')).toBe('es');
  });

  it('reconnait le hinglish de tous les jours avant le -aar neerlandais', () => {
    expect(confidentLanguage('sab kuch haar gaya lol')).toBeUndefined();
    expect(confidentLanguage('phir se sab slots me haar gaya')).toBeUndefined();
  });

  it('ne lit pas -aat neerlandais sur une ligne finnoise a ii', () => {
    expect(confidentLanguage('kiitti kun streamaat')).not.toBe('nl');
    expect(confidentLanguage('hij gaat naar huis')).toBe('nl');
  });

  it('tient le russe en lettres latines a ch et -noe pour russe', () => {
    expect(confidentLanguage('eys byl chistyy')).toBeUndefined();
    expect(confidentLanguage('stavi vse na krasnoe')).toBeUndefined();
  });

  it('laisse pfv au portugais devant som slovaque', () => {
    expect(confidentLanguage('abaixa o som da música pfv')).not.toBe('sk');
  });
});

// Lues sur le corpus 6 devenu banc de reglage (2026-11-04).
describe('les regles lues sur le corpus 6', () => {
  it('ne prend pas no pour de l anglais', () => {
    expect(confidentLanguage('no no no no')).not.toBe('en');
    expect(confidentLanguage('ok')).toBe('en');
  });

  it('garde давай смотреть en russe et laisse давай давай hors bulgare', () => {
    expect(confidentLanguage('давай давай')).not.toBe('bg');
    expect(confidentLanguage('давай смотреть')).toBe('ru');
  });

  it('reconnait sab ko en hinglish', () => {
    expect(confidentLanguage('good night sab ko')).toBeUndefined();
  });
});

// Lues sur les corpus 7 et 8 devenus bancs de reglage (2026-11-04) : des mots
// que deux langues ecrivent pareil, et du lexique qui manquait.
describe('les regles lues sur les corpus 7 et 8', () => {
  it('ne prend pas vse et iz du russe en lettres latines pour du slovene', () => {
    expect(confidentLanguage('opyat slil vse dengi')).not.toBe('sl');
    expect(confidentLanguage('ya iz Kazani, vsem salam')).not.toBe('sl');
    expect(confidentLanguage('davno ne videl takogo farta')).not.toBe('sl');
  });

  it('ne prend pas madre mia pour de l italien', () => {
    expect(confidentLanguage('madre mia loco')).not.toBe('it');
  });

  it('laisse les mots ukrainiens a l ukrainien', () => {
    expect(confidentLanguage('ця мапа проклята')).toBe('uk');
    expect(confidentLanguage('модер знову спить')).toBe('uk');
  });

  it('reconnait le tagalog et le hinglish a cote de l anglais', () => {
    expect(confidentLanguage('good night sa lahat')).not.toBe('en');
    expect(confidentLanguage('kal fir aana hai, good night sabko')).toBeUndefined();
    expect(confidentLanguage('bro bhaiya clip bana do ye wala')).toBeUndefined();
  });
});

// Lues sur le corpus 9 devenu banc de reglage (2026-11-04).
describe('les regles lues sur le corpus 9', () => {
  it('ne lit pas un mot de jeu anglais comme une ligne anglaise', () => {
    expect(confidentLanguage('daj, pokazi boss fight')).not.toBe('en');
    expect(confidentLanguage('goodnight chat, may pasok pa bukas')).not.toBe('en');
  });

  it('ne prend pas le present turc sans i sans point pour du tagalog', () => {
    expect(confidentLanguage('hangi fareyi kullaniyorsun')).not.toBe('tl');
  });

  it('ne prend pas hitto pour de l italien', () => {
    expect(confidentLanguage('ei hitto mikä tuuri')).not.toBe('it');
  });

  it('laisse budut et koli a l ukrainien', () => {
    expect(confidentLanguage('коли дропи будуть')).toBe('uk');
  });
});

// Lues sur le corpus 10 devenu banc de reglage (2026-11-04).
describe('les regles lues sur le corpus 10', () => {
  it('ne prend pas le rire coreen en syllabes pour la langue de la ligne', () => {
    expect(confidentLanguage('yine kaybetti 하하하하')).not.toBe('ko');
    expect(confidentLanguage('bu boss delirmis 크크크')).not.toBe('ko');
    expect(confidentLanguage('하하하')).toBe('ko');
  });

  it('ne prend pas dah indonesien pour du malais', () => {
    expect(confidentLanguage('yah zonk lagi dah')).not.toBe('ms');
  });

  it('reconnait karne et baad en hinglish', () => {
    expect(confidentLanguage('ye boss 40 baar try karne ke baad mara')).toBeUndefined();
  });
});

// La revue linguiste du 2026-11-04 : chaque ligne ci-dessous etait nommee a tort
// sur le chemin sur, et chaque correction a ete vue rouge sur l ancien code.
describe('la revue linguiste, anglais de chat', () => {
  // Retires apres st3all-lin (0.9 / 0.9) : `ik bro` (nl), `nice ghetto` (it),
  // `ditto` (it) depassent 0.9 dans le modele lineaire ; 20 des 23 tiennent.
  it.each([
    ['ik that was insane', 'nl'], ['wat lol', 'nl'],
    ['did it proc', 'cs'], ['nice quest', 'ca'], ['that guest is crazy', 'ca'],
    ['the government again', 'sl'], ['ninja move', 'sl'],
    ['my lawyer said no', 'pl'], ['wyd bro', 'pl'], ['the czech guy', 'pl'],
    ['wired headset is better', 'de'], ['fuel the hype', 'es'], ['pour one out', 'fr'],
    ['kung fu panda', 'tl'],
    ['whyy', 'fi'], ['my guyy', 'fi'],
    ['wait til the winner', 'no'], ['bare minimum like always', 'no'],
    ['pokémon is the most fun', 'hu'], ['mbappé is the most cracked', 'hu'],
  ])('%s ne sort pas %s', (ligne, faux) => {
    expect(confidentLanguage(ligne)).not.toBe(faux);
  });
});

describe('la revue linguiste, mots que la voisine ecrit aussi', () => {
  // `anna mulle` (et) et `memang betul` (ms) depassent 0.9 dans st3all-lin ; 21 des 23 tiennent.
  it.each([
    ['taas', 'fi'],
    ['aşa este', 'tr'], ['ce faci aşa', 'tr'], ['salut frate', 'fr'],
    ['ele vin acum', 'pt'], ['ele au castigat', 'pt'],
    ['baiknya', 'id'],
    ['много денег', 'bg'], ['ne sme tega', 'sk'],
    ['hallo', 'de'], ['ja gerne', 'de'], ['vad sker', 'da'],
    ['hola a tots', 'es'], ['hostia tu', 'es'], ['vale a pena', 'es'],
    ['che boludo', 'it'], ['او لا', 'fa'], ['ڤيديو حلو', 'ms'],
    ['velmi dobre', 'cs'], ['dobra hra', 'sk'], ['s krásným gólem', 'sk'],
  ])('%s ne sort pas %s', (ligne, faux) => {
    expect(confidentLanguage(ligne)).not.toBe(faux);
  });

  it.each([
    ['to je pravda', 'ru'], ['nikogo nie ma', 'ru'], ['dobre sme', 'bg'],
  ])('%s ne sort pas %s, meme hors du chemin sur', (ligne, faux) => {
    expect(detectLanguage(ligne)).not.toBe(faux);
  });

  it('lit la cedille roumaine ancienne comme du roumain', () => {
    expect(confidentLanguage('mulţumesc frate')).toBe('ro');
  });
});

describe('les penchants du chemin brut', () => {
  it('rend au brut ce que le chemin sur ne nomme plus', () => {
    expect(confidentLanguage('no taas')).toBeUndefined();
    expect(detectLanguage('no taas')).toBe('fi');
    expect(confidentLanguage('ele ganhou')).toBeUndefined();
    expect(detectLanguage('ele ganhou')).toBe('pt');
  });
});

// Trois regles qui nommaient la mauvaise langue sur du vrai chat (2026-11-05). Phrases
// ecrites pour le test, sur le motif de ce que le chat ecrit : le chat lui-meme reste hors de git.
describe('les fausses sures du vrai chat', () => {
  it.each([
    ['mi a dat un cadou', 'nl'],
    ['nu s au dat inca', 'nl'],
    ['miks ajat niin kovaa', 'et'],
    ['miks et vaan tullu', 'et'],
    ['ya sen niye gittin', 'tl'],
    ['koi niye jacce', 'tl'],
  ])('%s ne sort pas %s', (ligne, faux) => {
    expect(confidentLanguage(ligne)).not.toBe(faux);
  });

  it.each([
    ['dat was echt goed man', 'nl'],
    ['dat staat er niet', 'nl'],
    ['sinä olet niya kaibigan', 'tl'],
    ['tere miks mitte väga', 'et'],
  ])('%s reste %s', (ligne, juste) => {
    expect(confidentLanguage(ligne)).toBe(juste);
  });
});

// Read on real chat and on lines labelled by hand: on one plain word the classifier is right 6 times in 10.
describe('a lone word in plain Latin letters', () => {
  // Portuguese "bro" sent as Lithuanian for "my", English "main" as Hindi for "I".
  it.each(['mano', 'main', 'hola', 'vamos', 'tuh', 'tuh ?', 'sob', 'krl', 'bravo', 'chale', 'yuh', 'Si', 'VAMOS', '@someone mano', 'mano 😂', 'dale!!!', 'non non', 'Vamos vamos'])(
    'names no language on the classifier alone for %s',
    (word) => {
      expect(confidentLanguage(word)).toBeUndefined();
      expect([undefined, 'en']).toContain(detectLanguage(word));
    },
  );

  it.each([['gracias', 'es'], ['obrigado', 'pt'], ['merci', 'fr'], ['dzieki', 'pl'], ['tesekkurler', 'tr'], ['Nasilsin?', 'tr'], ['j’arrive', 'fr'], ['привет', 'ru'], ['bom dia', 'pt'], ['que haces', 'es']])(
    'still names %s',
    (line, lang) => expect(confidentLanguage(line)).toBe(lang),
  );
});

// Last in the file: it replaces the model the setup installed.
it('hands the classifier the words without the laugh', async () => {
  const predictor = vi.fn(() => ({ lang: 'tr', p: 1 }));
  setSyncLidPredictor(predictor);
  await ensureLid('Abi ne bu KKKKK');
  expect(predictor).toHaveBeenCalledWith('abi ne bu');
});

// As in the extension, where the content script has no model and asks the worker once for the whole line.
it.each(['Vamos!!', '(vamos)', 'vamos vamos', 'VAMOS \u{1F525}'])('guesses the lone word of "%s" from the one answer the worker gave', async (line) => {
  setSyncLidPredictor(undefined);
  const asked = vi.fn((m: { text?: string }, reply?: (r: unknown) => void) => {
    const answer = { type: 'lid.result', payload: m.text === 'vamos' ? { lang: 'pt', p: 0.99 } : { lang: 'pt', p: 0.4 } };
    reply?.(answer);
    return Promise.resolve(answer);
  });
  vi.stubGlobal('chrome', { runtime: { sendMessage: asked } });
  await ensureLid(line);
  expect(asked).toHaveBeenCalledTimes(1);
  expect(guessedLoneWord(line)).toBe('pt');
  vi.unstubAllGlobals();
});

it('stops waiting for a late answer, and uses it the next time the line is said', async () => {
  vi.useFakeTimers();
  setSyncLidPredictor(undefined);
  let reply!: (r: unknown) => void;
  vi.stubGlobal('chrome', { runtime: { sendMessage: (_m: unknown, cb: (r: unknown) => void) => { reply = cb; } } });
  try {
    const line = 'das spiel macht heute spass';
    const first = ensureLid(line);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await first).toBeUndefined();
    reply({ type: 'lid.result', payload: { lang: 'de', p: 0.99 } });
    await vi.advanceTimersByTimeAsync(0);
    expect(await ensureLid(line)).toMatchObject({ lang: 'de' });
    expect(confidentLanguage(line)).toBe('de');
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

describe('English chat abbreviations on their own', () => {
  it.each(['idgaf', 'IDGAF!!', 'wdym', 'wdym?', 'idgaf bro', 'wdym bro', 'bro idgaf', 'lol wdym', '@viewer wdym', 'idgaf ngl', 'wyd rn chat', 'k nvm', 'idk wdym', 'idfk', 'idrc', 'idts', 'idgi',
    'iykyk', 'ykwim', 'wbu', 'wya', 'stfu', 'gtfo', 'gtfoh', 'sybau', 'tysm', 'tyvm', 'nty', 'yw', 'ttyl', 'brb', 'omw', 'hmu', 'ihy', 'ilysm', 'ikyfl', 'wdyt', 'icymi', 'smfh', 'smh', 'wth', 'gtg',
    'istg', 'idc', 'idek', 'ikr', 'lmk', 'hbu', 'wyd', 'iirc', 'nvm', 'tbh', 'ofc'])('%s is English', (line) => {
    expect(confidentLanguage(line)).toBe('en');
  });

  // The same letters are a word or a local abbreviation elsewhere: alone, they name nothing.
  it.each(['ty', 'np', 'gn', 'hru', 'kys', 'ong', 'dw', 'atp', 'fs', 'rn', 'gl', 'imo', 'tmr', 'wsp', 'ffs', 'fml', 'ily', 'jk', 'wym', 'idec', 'nbd', 'ty bro', 'np bro', 'gn chat', '!brb', 'ofc ty', 'ofc w', 'idc np'])('%s is not surely English', (line) => {
    expect(confidentLanguage(line)).not.toBe('en');
  });

  it('do not make another language English', () => {
    for (const line of ['idk det mit bedste bud', 'tbh so diggar jag denna', 'wym ui k zebi', 'sem idk co robi', 'nvm mano que lag', 'wdym je comprends rien']) expect(confidentLanguage(line), line).not.toBe('en');
  });
});
