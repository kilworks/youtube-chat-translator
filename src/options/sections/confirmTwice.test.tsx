import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { defaultSettings } from '~/shared/settings';

/**
 * A press that confirms left its 2.5 s timer running: armed again right after,
 * the button was disarmed by that old timer and the second press did nothing.
 */
vi.mock('~/shared/messages', () => ({ send: vi.fn(() => Promise.resolve({ type: 'noop' })) }));
const { AdvancedSection } = await import('./AdvancedSection');

let host: HTMLDivElement | undefined;

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = undefined;
  vi.useRealTimers();
});

it.each(['Clear translation cache', 'Reset usage stats', 'Reset all settings to defaults'])(
  '%s stays armed for its own 2.5 s',
  async (label) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    render(<AdvancedSection settings={defaultSettings()} onPatch={() => {}} />, host);
    vi.useFakeTimers();
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent === label)!;
    const press = async (): Promise<void> => {
      button.click();
      await vi.advanceTimersByTimeAsync(50);
    };
    // Arm, confirm, arm again.
    await press();
    await press();
    // "Reset all" reloads the page on a real confirm; the mock answers and happy-dom ignores it.
    await press();
    expect(button.textContent).toBe('click again to confirm');
    await vi.advanceTimersByTimeAsync(2400);
    expect(button.textContent).toBe('click again to confirm');
    await vi.advanceTimersByTimeAsync(200);
    expect(button.textContent).toBe(label);
  },
);
