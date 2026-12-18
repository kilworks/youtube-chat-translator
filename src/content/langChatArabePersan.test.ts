import { describe, expect, it } from 'vitest';
import { runMatrix, type Cell } from './langMatrix';
import { LANG_CHAT_AR_FA } from './langChatArabePersan';
import { confidentLanguage, detectLanguage } from './langDetect';

/**
 * Le chat arabe dialectal contre le chat persan. Ce que le corpus mesure et sa
 * limite sont ecrits en tete de `langChatArabePersan.ts`.
 */

const DETECT = runMatrix(detectLanguage, LANG_CHAT_AR_FA);
const SURE = runMatrix(confidentLanguage, LANG_CHAT_AR_FA);
const plain = (c: Cell) => ({ right: c.right, silent: c.silent, wrong: c.wrong });
const total = (run: typeof DETECT, l: string) => {
  const b = run.byLang.get(l)!;
  return {
    right: b.short.right + b.medium.right + b.long.right,
    silent: b.short.silent + b.medium.silent + b.long.silent,
    wrong: b.short.wrong + b.medium.wrong + b.long.wrong,
  };
};

describe('chat arabe contre chat persan, 2026-10-09', () => {
  // 31 / 7 / 2 sous franc ; 39 / 1 / 0 avec st3all-lin (2026-12-12).
  it('nomme l arabe du chat que franc prenait pour du persan', () => {
    expect(total(DETECT, 'ar')).toEqual({ right: 39, silent: 1, wrong: 0 });
  });

  // 30 / 9 / 1 sous franc ; 35 / 2 / 3 avec st3all-lin (2026-12-12).
  it('gagne du rappel sur le persan avec st3all-lin', () => {
    expect(total(DETECT, 'fa')).toEqual({ right: 35, silent: 2, wrong: 3 });
  });

  // 39 / 41 / 0 avant st3all-lin ; 62 / 15 / 3 avec st3all-lin 0.9 / 0.9.
  it('etend la langue source sure avec st3all-lin', () => {
    expect(plain(SURE.total)).toEqual({ right: 62, silent: 15, wrong: 3 });
  });

  it('lit les salutations arabes comme de l arabe', () => {
    for (const t of ['مرحبا', 'مرحبا شباب', 'شو صار', 'وش صار', 'منور', 'نورت', 'حلو', 'تسلم']) {
      expect(detectLanguage(t), t).toBe('ar');
    }
  });

  // Les pieges : des mots que les deux langues ecrivent, employes a la persane.
  // Aucun ne doit sortir arabe.
  it('ne lit pas en arabe les mots que le persan ecrit aussi', () => {
    for (const t of ['ممتاز بود', 'تمام شد', 'بس کن', 'خلاص شدم']) {
      expect(detectLanguage(t), t).not.toBe('ar');
    }
  });
});
