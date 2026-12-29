import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeModelBytes, lidFeatures, lidNormalize, lidPredict } from './model';

const BIN_PATH = resolve(import.meta.dirname, '../../../public/lid/st3all-lin.bin');
const rawBytes = new Uint8Array(readFileSync(BIN_PATH));
const model = decodeModelBytes(rawBytes);

describe('lid model (st3all-lin binary)', () => {
  it('decodes and verifies checksum of public/lid/st3all-lin.bin', () => {
    expect(model).toBeDefined();
    expect(model!.buckets).toBe(65536);
    expect(model!.labels.length).toBeGreaterThanOrEqual(40);
  });

  it('has no answer for empty or blank text', () => {
    expect(lidPredict('', model)).toBeUndefined();
    expect(lidPredict('   \n ', model)).toBeUndefined();
  });

  it('stays below the 0.9 confidence threshold on unseen scripts and emoji', () => {
    expect(lidPredict('გამარჯობა მეგობარო', model)!.p).toBeLessThan(0.9);
    expect(lidPredict('🔥🔥🔥 💀', model)!.p).toBeLessThan(0.9);
  });

  it('names clear chat sentences with high calibrated confidence', () => {
    const cases: [string, string][] = [
      ['je ne sais pas ce qu il fait', 'fr'],
      ['no se que esta haciendo este tio', 'es'],
      ['я не знаю что он делает', 'ru'],
      ['bu ne boyle ya cok iyi oynadi', 'tr'],
      ['nie wiem co on teraz robi', 'pl'],
    ];
    for (const [line, want] of cases) {
      const got = lidPredict(line, model);
      expect(got?.lang, line).toBe(want);
      expect(got?.p ?? 0, line).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('caps the cost of a very long paste', () => {
    const long = 'lorem ipsum dolor sit amet '.repeat(200);
    // Counted: the model reads one row of weights per feature, and a count does not depend on the machine.
    const features = (text: string): number => lidFeatures(lidNormalize(text), model!.buckets).length;
    expect(features(long)).toBeLessThan(1500);
    expect(features(long.repeat(10))).toBe(features(long));
    // The prediction goes through that cap: what comes after it changes nothing.
    expect(lidPredict(`${long}я не знаю что он делает`, model)).toEqual(lidPredict(long, model));
    // Timed too, for the steps a count does not see. The best of twenty: a busy machine slows the average.
    let best = Infinity;
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      lidPredict(long + i, model);
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(2);
  });

  it('hashes non-BMP characters by code point', () => {
    expect(lidFeatures(lidNormalize('𠀋'), 1 << 20)).toHaveLength(3 + 2 + 1 + 1);
  });

  it('refuses corrupt, truncated, or bit-flipped weights', () => {
    expect(decodeModelBytes(new Uint8Array([0, 1, 2]))).toBeUndefined();
    expect(decodeModelBytes(rawBytes.subarray(0, 4000))).toBeUndefined();
    const flipped = new Uint8Array(rawBytes);
    flipped[100] = (flipped[100] ?? 0) ^ 0xff;
    expect(decodeModelBytes(flipped)).toBeUndefined();
  });
});
