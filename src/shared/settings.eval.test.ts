import { afterAll, expect, it, vi } from 'vitest';

afterAll(() => vi.unstubAllGlobals());

// An extension may not turn text into code. Zod tries once and carries on, but Firefox writes the
// refusal in the console as an error, for every page, popup and chat opened.
it('reads the settings without trying to run text as code', async () => {
  const run = vi.fn(function () {
    throw new EvalError('blocked by CSP');
  });
  vi.stubGlobal('Function', run);
  const { defaultSettings, parseSettingsJson } = await import('./settings');
  expect(parseSettingsJson(JSON.stringify({ ...defaultSettings(), targetLang: 'ja' }))).toEqual({ ...defaultSettings(), targetLang: 'ja' });
  expect(run).not.toHaveBeenCalled();
});
