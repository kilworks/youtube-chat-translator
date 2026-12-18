import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decodeModelBytes, lidPredict } from '~/shared/lid/model';
import { setSyncLidPredictor } from '~/content/langDetect';

// Load the shipped binary model once for unit tests so langDetect / langMatrix
// exercise the exact same st3all-lin weights the service worker runs in production,
// without pulling node:fs into browser bundles.
const binPath = resolve(import.meta.dirname, '../../public/lid/st3all-lin.bin');
const model = decodeModelBytes(new Uint8Array(readFileSync(binPath)));
if (model) {
  setSyncLidPredictor((text) => lidPredict(text, model));
}
