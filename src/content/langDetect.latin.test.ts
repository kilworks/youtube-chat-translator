import { describe, expect, it } from 'vitest';
import { confidentLanguage, detectLanguage } from './langDetect';

/**
 * Le banc latin, ligne par ligne, verdict courant compris.
 *
 * C'est un registre, pas une cible. La troisieme colonne est ce que la detection
 * REND aujourd'hui et la quatrieme ce qu'elle ose envoyer au moteur comme langue
 * source ; quand la troisieme ne vaut pas la deuxieme, la ligne est un defaut
 * connu et mesure, pas un comportement voulu.
 *
 * Le pendant non latin, `langDetect.dix.test.ts`, se tient a un plancher net,
 * vingt-cinq sur vingt-cinq, parce que l'ecriture decide. Ici c'est franc qui
 * decide et les taux vont de 1 sur 4 a 4 sur 5 selon la langue : un plancher n'y
 * serait que du bruit, et une cible inventee serait pire. Ce que ce fichier
 * garantit est plus utile qu'un plancher : toute modification du detecteur, de
 * la table de mots courts ou des tables de rires fait rougir exactement les
 * lignes qui bougent, et la revue voit le sens du mouvement.
 *
 * Il est ici parce que la grille des 41 cas a ete mesuree, jamais commitee,
 * perdue, puis remesuree, et que le corpus court prenait le meme chemin. Un
 * fichier de tests ne pese rien dans le bundle livre, `audit-poids` le verifie.
 */
type Ligne = [texte: string, vraie: string, rendu: string | undefined, source: string | undefined];

const BANC: Ligne[] = [
  ['que hace este tipo', 'es', 'es', 'es'],
  ['no puede ser jaja', 'es', 'es', 'es'],
  ['esta jugando muy mal hoy', 'es', 'es', 'es'],
  ['alguien sabe que paso', 'es', 'es', 'es'],
  ['me encanta este stream', 'es', 'es', 'es'],
  ['se ha suscrito por 3 meses', 'es', undefined, undefined],
  ['dale que se puede', 'es', 'es', 'es'],
  ['estan todos dormidos o que', 'es', undefined, undefined],
  ['esse cara e muito bom', 'pt', 'pt', 'pt'],
  ['nao acredito nisso', 'pt', 'pt', 'pt'],
  ['ta jogando demais hoje', 'pt', 'pt', 'pt'],
  ['alguem sabe o que aconteceu', 'pt', 'pt', 'pt'],
  ['que isso mano kkkk', 'pt', 'pt', 'pt'],
  ['vamos ganhar essa', 'pt', 'pt', 'pt'],
  ['il joue vraiment mal la', 'fr', 'fr', 'fr'],
  ['quelqu un a vu ce qui s est passe', 'fr', 'fr', 'fr'],
  ['trop fort le mec', 'fr', 'fr', 'fr'],
  ['je comprends rien du tout', 'fr', 'fr', 'fr'],
  ['ca part en cacahuete', 'fr', 'fr', 'fr'],
  ['non ci posso credere', 'it', 'it', 'it'],
  ['sta giocando malissimo', 'it', 'it', 'it'],
  ['qualcuno ha visto cosa e successo', 'it', 'it', 'it'],
  ['che bella partita', 'it', 'it', 'it'],
  ['der spielt richtig schlecht', 'de', 'de', 'de'],
  ['was ist denn hier los', 'de', 'de', 'de'],
  ['hat jemand gesehen was passiert ist', 'de', 'de', 'de'],
  ['das war echt stark', 'de', 'de', 'de'],
  ['bu adam cok iyi oynuyor', 'tr', 'tr', 'tr'],
  ['ne oluyor burada', 'tr', 'tr', 'tr'],
  ['inanamiyorum ya', 'tr', 'tr', 'tr'],
  ['goren var mi ne oldu', 'tr', 'tr', 'tr'],
  ['hij speelt echt slecht', 'nl', 'nl', 'nl'],
  ['wat gebeurt er nu', 'nl', 'nl', 'nl'],
  ['dat was echt goed man', 'nl', 'nl', 'nl'],
  ['on gra naprawde slabo', 'pl', 'pl', 'pl'],
  ['co tu sie dzieje', 'pl', 'pl', 'pl'],
  ['nie moge w to uwierzyc', 'pl', 'pl', 'pl'],
  ['dia main jelek banget', 'id', 'id', 'id'],
  ['ada apa sih ini', 'id', 'id', 'id'],
  ['gila sih ini keren', 'id', 'id', 'id'],
  ['joaca foarte prost azi', 'ro', 'ro', 'ro'],
  ['ce se intampla aici', 'ro', 'ro', 'ro'],
  ['han spelar riktigt daligt', 'sv', 'sv', 'sv'],
  ['vad hander har nu', 'sv', 'sv', 'sv'],
  ['hraje fakt spatne dneska', 'cs', 'cs', 'cs'],
  ['co se to tu deje', 'cs', 'cs', 'cs'],
  ['no choi qua te hom nay', 'vi', 'vi', 'vi'],
  ['he is playing so bad today', 'en', 'en', 'en'],
  ['anyone know what happened', 'en', 'en', 'en'],
  ['that was actually insane', 'en', 'en', 'en'],
  ['chat is going crazy rn', 'en', 'en', 'en'],
];

describe('le banc latin, ligne par ligne', () => {
  it.each(BANC)('%s', (texte, _vraie, rendu, source) => {
    expect(detectLanguage(texte)).toBe(rendu);
    expect(confidentLanguage(texte)).toBe(source);
  });
});

describe('les totaux du banc latin', () => {
  // Ces trois nombres sont ce que la passe a publie. Ils sont ici pour qu'un
  // changement du detecteur les fasse bouger sous les yeux de la revue plutot
  // que dans un journal que personne ne rouvre.
  //
  // Le banc a deja servi deux fois. Il etait a 28 justes, 10 silences et 13
  // fausses, et l'ajout des mots de structure dans `SHORT_WORD_LANG` l'a porte
  // a 33 / 7 / 11 en faisant rougir six lignes, toutes dans le bon sens. La
  // seconde passe est l'extension du meme lexique aux vingt langues latines
  // qu'il ignorait : `sih` nomme l'indonesien, donc `ada apa sih ini` cesse
  // d'etre lu malais et `gila sih ini keren` cesse d'etre muet. Une FAUSSE et un
  // silence deviennent justes, et le chemin SUR les nomme toutes les deux, la
  // ou il se taisait.
  //
  // Troisieme passe : la terminaison -issimo, ajoutee a la table sans borne,
  // nomme `sta giocando malissimo` sur les deux chemins. Un silence de plus
  // devient juste.
  //
  // Quatrieme passe, celle des mots outils frequents : `che` nomme `che bella
  // partita` et `wat` nomme `wat gebeurt er nu`, qui etait lue ALLEMANDE. Une
  // fausse devient juste, ce qui est le premier mouvement de ce compteur-la
  // depuis que le banc existe, et le chemin sur nomme les deux.
  //
  // Cinquieme passe : la terminaison -day nomme `he is playing so bad today` sur
  // le chemin SUR, la ou il se taisait. Ces trois totaux ne bougent pas, ils ne
  // comptent que la colonne `detectLanguage` ; c'est la quatrieme colonne qui
  // change, et c'est elle qui decide de ce qui part au moteur.
  //
  // Septieme passe, les mots outils exclusifs : trois lignes de plus passent de
  // muettes a nommees sur le chemin sur, et elles sont toutes les trois dans la
  // bonne langue. `ist` nomme les deux allemandes, `hij` la neerlandaise. Les
  // trois assertaient le SILENCE, donc le defaut et pas une propriete : c'est
  // la troisieme fois que le cas 4.7 se presente sur ce banc.
  //
  // Sixieme passe, les portes a mot : `quelqu un a vu ce qui s est passe` passe
  // de muet a `fr` sur le chemin sur. `ce` ouvre la porte ro/fr, le roumain n'a
  // rien sur cette ligne, le francais a `est`. La ligne est du francais et le
  // test attendait le SILENCE, donc il assertait le defaut et pas une propriete,
  // cas 4.7 du protocole. Quatrieme colonne encore, totaux inchanges.
  // Huitieme passe, le lot de mots outils exclusifs : `joaca foarte prost azi`
  // etait lue FRANCAISE par franc et elle est roumaine. `foarte` la nomme sur
  // les deux chemins. C'est la DEUXIEME fausse que ce banc perd depuis qu'il
  // existe, et la premiere l'avait ete par le meme mecanisme, un mot outil.
  // Neuvieme passe, les mots en plein air : `il joue vraiment mal la` passe de
  // muet a `fr` sur le chemin sur. `joue` est un mot francais que personne
  // d'autre n'ecrit, et la ligne ne porte aucun accent, donc aucune porte ne
  // pouvait la servir. Le test attendait le SILENCE sur une ligne francaise,
  // donc il assertait le defaut : cas 4.7, cinquieme fois sur ce banc. Totaux
  // inchanges, c'est la quatrieme colonne qui bouge.
  // Dixieme passe, la paire malais-indonesien en plein air : `dia main jelek
  // banget` passe de MUETTE a `id` sur les deux chemins. `banget` etait derriere
  // la porte ms/id, ou il fallait qu un mot partage se declenche d abord, et
  // cette ligne n en porte aucun. C est le premier silence que la colonne
  // `detectLanguage` perd depuis six passes, donc les totaux bougent : 38 justes
  // et 5 silences deviennent 39 et 4.
  // Onzieme passe, les mots outils des six dernieres langues : `dat was echt
  // goed man` etait lue ALLEMANDE par franc et elle est neerlandaise. `dat` la
  // nomme sur les deux chemins. C est la TROISIEME fausse que ce banc perd
  // depuis qu il existe, et les trois l ont ete par le meme mecanisme, un mot
  // outil rendu au plein air.
  // Douzieme passe (2026-12-12, st3all-lin 0.9 / 0.9 dans le Service Worker, franc retire) :
  // 40 / 4 / 7 deviennent 49 justes, 2 silences, 0 fausse, et 49 sur 51 en source sure.
  it('sont 49 justes, 2 silences et 0 fausse sur 51', () => {
    let justes = 0;
    let silences = 0;
    let faux = 0;
    for (const [, vraie, rendu] of BANC) {
      if (rendu === undefined) silences++;
      else if (rendu === vraie) justes++;
      else faux++;
    }
    expect({ justes, silences, faux, total: BANC.length }).toEqual({
      justes: 49,
      silences: 2,
      faux: 0,
      total: 51,
    });
  });

  // Le chiffre qui decide depuis la comparaison franc contre tinyld : combien de
  // lignes non anglaises finissent classees anglaises, donc jetees en silence
  // par `ignoreEnglish`. Une seule, et c'est une ligne anglaise, donc zero.
  it('ne classent aucune ligne non anglaise comme anglaise', () => {
    const anglicisees = BANC.filter(([, vraie, rendu]) => vraie !== 'en' && rendu === 'en');
    expect(anglicisees).toEqual([]);
  });

  // Une reponse SURE est celle qui part au moteur comme `sl`. Une seule erreur
  // ici coute plus cher que dix mauvais drapeaux, donc le banc l'interdit.
  it('ne declarent jamais une source sure fausse', () => {
    const menteuses = BANC.filter(([, vraie, , source]) => source !== undefined && source !== vraie);
    expect(menteuses).toEqual([]);
  });
});
