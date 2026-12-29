import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * The bar's counter is 11px text. Its colour is the accent's word colour, which theme.css
 * measures for text; thinned to 0.8 it fell to 3.54:1 on the light theme, under 4.5:1.
 */
it('writes the bar counter in the full word colour', () => {
  const css = readFileSync('src/content/inject.css', 'utf8');
  const rule = /\n\.kt-float-count \{([^}]*)\}/.exec(css)![1]!;
  expect(rule).toMatch(/\n\s*color: var\(--kt-green-ink\);/);
});
