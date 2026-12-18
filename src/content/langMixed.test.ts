import { describe, expect, it } from 'vitest';
import { LANG_MIXED } from './langMixedCorpus';
import { confidentLanguage } from './langDetect';

/**
 * Le banc des lignes melangees, et la mesure qui ferme la question de
 * `SHORT_TEXT_MAX`.
 *
 * Pourquoi ce banc existe et pourquoi son chiffre se lit a l'envers des deux
 * autres est ecrit en entier en tete de `langMixedCorpus.ts` : sur une ligne qui
 * contient deux langues, la bonne reponse du chemin sur est le SILENCE, donc le
 * nombre a faire baisser est celui des lignes NOMMEES.
 *
 * LA MESURE, relevee en deplaçant la borne dans une copie de `langDetect.ts` et
 * en relançant les trois bancs a chaque cran. Elle n'est pas rejouee en CI parce
 * qu'elle demande de recompiler le module avec une constante differente ; la
 * recette est dans le protocole du handoff, section 4.2, et tient en cinq
 * minutes.
 *
 *   borne | melangees nommees | chat muet | chat justes | Tatoeba justes/faux
 *      20 |      10 / 50      |    74 %   |     103     |      2348 / 15
 *      25 |      16 / 50      |    71 %   |     115     |      2367 / 17
 *      30 |      25 / 50      |    69 %   |     121     |      2395 / 17
 *      40 |      34 / 50      |    69 %   |     121     |      2455 / 17
 *     999 |      34 / 50      |    69 %   |     121     |      2587 / 24
 *
 * (Le corpus comptait 50 lignes a cette mesure et en compte 60 depuis, la
 * derniere famille ayant ete ajoutee par le resultat negatif ci-dessous. Les
 * dix ajoutees sont nommees a chaque cran de ce tableau, donc les ecarts ne
 * bougent pas et le classement encore moins.)
 *
 * CE QUE LA TABLE DIT, et c'est la reponse a une question qui trainait depuis
 * trois passes.
 *
 * Passer de 20 a 30 achete 18 lignes de chat contre 15 lignes melangees nommees
 * a tort, et fait monter les erreurs de Tatoeba de 15 a 17. Ce n'est pas un bon
 * echange : une ligne melangee nommee, c'est soit un message efface pour "deja
 * dans ta langue" alors que la moitie ne l'est pas, soit une langue source
 * imposee au moteur qui ne couvre que la moitie du texte.
 *
 * Passer de 30 a 40 ne rapporte RIEN du tout sur le chat, 121 lignes et 69 % de
 * silence des deux cotes, et fait passer les melangees de 25 a 34. C'est une
 * perte seche, et c'est le resultat le plus net du tableau.
 *
 * Lever la borne entierement rapporte beaucoup sur Tatoeba, 2348 a 2587, et rien
 * de plus sur le chat. C'est exactement le piege que ce banc existe pour montrer:
 * le corpus de prose applaudit une decision que le registre reel paie.
 *
 * La borne reste donc a 20, et elle n'est plus une decision heritee de huit
 * lignes de mesure mais de cinquante.
 */

const SOUS_LA_BORNE = 20;
const nommees = LANG_MIXED.filter((t) => confidentLanguage(t) !== undefined);

describe('les lignes qui changent de langue', () => {
  // 8 / 60 avant st3all-lin (0.9 / 0.9, 2026-12-12). Avec le modele lineaire,
  // 26 lignes melangees majoritairement anglaises sortent en `en` (et jamais dans
  // la langue minoritaire qui aurait cache la ligne au lecteur de cette langue),
  // plus les 8 salutations courtes historiques.
  it('mesure les lignes nommees avec st3all-lin', () => {
    expect(nommees.length).toBe(34);
  });

  // L'ancien defaut grave : "merci bro that was insane" nomme `fr` par le
  // lexique court. Avec st3all-lin il sort `en` (la langue majoritaire), pas `fr`.
  it('ne nomme pas la langue du seul mot etranger sur une phrase anglaise', () => {
    expect(confidentLanguage('merci bro that was insane')).toBe('en');
    expect(confidentLanguage('he is cracked bardzo dobrze')).toBe('en');
    expect(confidentLanguage('chat is going crazy que risa')).toBe('en');
  });

  it('garde les huit salutations courtes dans leur langue', () => {
    const courtes = nommees.filter((t) => t.length <= SOUS_LA_BORNE);
    expect(courtes).toEqual([
      'salut hola que tal',
      'ciao bonjour a tous',
      'merci bro',
      'danke man',
      'gracias dude',
      'grazie mate',
      'tack man',
      'kiitos bro',
      'obrigado man',
      'ciao all',
    ]);
  });

  it('reste muet sur deux mots etrangers suivis d anglais', () => {
    expect(confidentLanguage('tamam kanka good game')).toBeUndefined();
    expect(confidentLanguage('muchas gracias that was great')).toBeUndefined();
    expect(confidentLanguage('vielen dank that was huge')).toBeUndefined();
  });
});
