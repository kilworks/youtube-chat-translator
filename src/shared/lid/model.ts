/**
 * On-device language identification from quantized linear weights (`st3all-lin`).
 *
 * Pure TypeScript, zero dependencies, ~0.03 ms per line. Weights ship as a raw
 * binary file (`public/lid/st3all-lin.bin`, LID1 format with FNV-1a checksum)
 * loaded lazily once in the service worker so `content.js` carries zero model
 * bytes and `web_accessible_resources` stays empty.
 *
 * Feature extraction matches tools/lid/features.py: NFKC, lowercase, URLs -> ' u ',
 * digits -> '0', runs of 3+ identical chars -> 2, char 1-4-grams over ' ' + text + ' ',
 * and 'w:'-prefixed whitespace tokens, hashed by FNV-1a 32-bit into [0, buckets).
 */

const MAX_CHARS = 256; // a 5000-character paste costs what a normal line costs
const FNV_OFFSET = 0x811c9dc5;

const fnvStep = (h: number, b: number): number => Math.imul(h ^ b, 0x01000193) >>> 0;

export interface LidModel {
  buckets: number;
  labels: string[];
  temperature: number;
  bias: Float32Array;
  scale: Float32Array;
  weight: Int8Array;
}

export interface LidPrediction {
  lang: string;
  p: number;
}

export function lidNormalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/https?:\/\/\S+|www\.\S+/gu, ' u ')
    .replace(/[0-9]/g, '0')
    .replace(/(.)\1{2,}/gsu, '$1$1')
    .replace(/\s+/gu, ' ')
    .trim();
}

function utf8(cp: number): number[] {
  if (cp < 0x80) return [cp];
  if (cp < 0x800) return [0xc0 | (cp >> 6), 0x80 | (cp & 63)];
  if (cp < 0x10000) return [0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
  return [0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63)];
}

/** Hashed features of normalized text, each in [0, buckets). `buckets` is a power of two. */
export function lidFeatures(norm: string, buckets: number): number[] {
  const cps = Array.from(norm).slice(0, MAX_CHARS);
  const chars = [' ', ...cps, ' '].map((c) => utf8(c.codePointAt(0)!));
  const mask = buckets - 1;
  const out: number[] = [];
  for (let n = 1; n <= 4; n++) {
    for (let i = 0; i + n <= chars.length; i++) {
      let h = FNV_OFFSET;
      for (let k = i; k < i + n; k++) for (const b of chars[k]!) h = fnvStep(h, b);
      out.push(h & mask);
    }
  }
  const words = [' ', ...cps, ' '].join('').split(' ');
  for (const w of words) {
    if (!w) continue;
    let h = FNV_OFFSET;
    for (const b of [0x77, 0x3a]) h = fnvStep(h, b); // "w:"
    for (const c of Array.from(w)) for (const b of utf8(c.codePointAt(0)!)) h = fnvStep(h, b);
    out.push(h & mask);
  }
  return out;
}

/** Decode and checksum-verify a raw LID1 binary buffer; returns undefined on any corruption. */
export function decodeModelBytes(bytes: Uint8Array): LidModel | undefined {
  try {
    if (bytes.length < 20) return undefined;
    if (bytes[0] !== 0x4c || bytes[1] !== 0x49 || bytes[2] !== 0x44 || bytes[3] !== 0x31) return undefined; // 'LID1'
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = bytes.length - 4;
    let h = FNV_OFFSET;
    for (let i = 0; i < end; i++) h = fnvStep(h, bytes[i]!);
    if (h !== view.getUint32(end, true)) return undefined;
    let o = 4;
    const buckets = view.getUint32(o, true);
    const classes = view.getUint32(o + 4, true);
    const temperature = view.getFloat32(o + 8, true);
    o += 12;
    if (buckets === 0 || (buckets & (buckets - 1)) !== 0 || classes === 0 || !(temperature > 0)) return undefined;
    const labels: string[] = [];
    const dec = new TextDecoder();
    for (let c = 0; c < classes; c++) {
      if (o >= end) return undefined;
      const len = bytes[o]!;
      if (o + 1 + len > end) return undefined;
      labels.push(dec.decode(bytes.subarray(o + 1, o + 1 + len)));
      o += 1 + len;
    }
    const floats = (n: number): Float32Array | undefined => {
      if (o + 4 * n > end) return undefined;
      const a = new Float32Array(n);
      for (let i = 0; i < n; i++) a[i] = view.getFloat32(o + 4 * i, true);
      o += 4 * n;
      return a;
    };
    const bias = floats(classes);
    const scale = floats(buckets);
    if (!bias || !scale || o + buckets * classes !== end) return undefined;
    const weight = new Int8Array(bytes.buffer, bytes.byteOffset + o, buckets * classes);
    return { buckets, labels, temperature, bias, scale, weight };
  } catch {
    return undefined;
  }
}

/** Calibrated class probabilities, or undefined when there is no model or no text. */
export function lidProbabilities(text: string, model: LidModel | undefined): Map<string, number> | undefined {
  if (!model) return undefined;
  const norm = lidNormalize(text);
  if (!norm) return undefined;
  const feats = lidFeatures(norm, model.buckets);
  const C = model.labels.length;
  const z = new Float64Array(C);
  for (const f of feats) {
    const s = model.scale[f]!;
    const row = f * C;
    for (let c = 0; c < C; c++) z[c]! += s * model.weight[row + c]!;
  }
  let max = -Infinity;
  for (let c = 0; c < C; c++) {
    z[c] = (z[c]! / feats.length + model.bias[c]!) / model.temperature;
    if (z[c]! > max) max = z[c]!;
  }
  let sum = 0;
  for (let c = 0; c < C; c++) sum += z[c] = Math.exp(z[c]! - max);
  const out = new Map<string, number>();
  for (let c = 0; c < C; c++) out.set(model.labels[c]!, z[c]! / sum);
  return out;
}

/** Most likely language and its calibrated probability. */
export function lidPredict(text: string, model: LidModel | undefined): LidPrediction | undefined {
  const probs = lidProbabilities(text, model);
  if (!probs) return undefined;
  let lang = '';
  let p = -1;
  for (const [l, v] of probs) if (v > p) [lang, p] = [l, v];
  return { lang, p };
}
