import { afterAll } from 'vitest';

/**
 * A closed tab takes its timers with it; a test file has to do the same. happy-dom leaves setTimeout and
 * setInterval to Node, so the content script of the last test went on after `document` was gone, and its next
 * timer failed a run whose tests had all passed.
 */
type Scope = Pick<typeof globalThis, 'setTimeout' | 'setInterval'>;
type Timer = ReturnType<typeof setTimeout>;
type Start = (run: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => Timer;

/** Tracks every timer `scope` starts from now on. The function returned stops those left and gives `scope` its own back. */
export function trackTimers(scope: Scope): () => void {
  const own: Scope = { setTimeout: scope.setTimeout, setInterval: scope.setInterval };
  const running = new Set<Timer>();
  for (const name of ['setTimeout', 'setInterval'] as const) {
    const start = own[name] as Start;
    const tracked: Start = (run, ms, ...args) => {
      const timer = start(
        (...given) => {
          if (name === 'setTimeout') running.delete(timer);
          run(...given);
        },
        ms,
        ...args,
      );
      running.add(timer);
      return timer;
    };
    Object.assign(scope, { [name]: tracked });
  }
  return () => {
    for (const timer of running) clearTimeout(timer);
    running.clear();
    Object.assign(scope, own);
  };
}

// Registered before the hooks of the test file, so it runs after them.
afterAll(trackTimers(globalThis));
