import { render } from 'preact';
import { act } from 'preact/test-utils';
import { vi } from 'vitest';

/**
 * Ends a test that drew the options page or the popup: unmounts first, then takes the stubbed `chrome` away.
 * Emptying the body alone left the page alive, and a late redraw read a `chrome` that was gone.
 */
export async function leavePage(): Promise<void> {
  // act: the clean-up of the effects runs now, while `chrome` is still there.
  await act(() => {
    for (const root of document.body.children) render(null, root);
  });
  document.body.textContent = '';
  vi.unstubAllGlobals();
}
