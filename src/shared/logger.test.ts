import { afterEach, describe, expect, it, vi } from 'vitest';
import { rootLogger } from './logger';

/** The "Debug" setting is read after every module has made its own logger: they must all follow it. */
describe('the debug setting', () => {
  afterEach(() => {
    rootLogger.setEnabled(false);
    vi.restoreAllMocks();
  });

  const spies = () => ({
    debug: vi.spyOn(console, 'debug').mockImplementation(() => undefined),
    info: vi.spyOn(console, 'info').mockImplementation(() => undefined),
    warn: vi.spyOn(console, 'warn').mockImplementation(() => undefined),
  });

  it('keeps debug and info quiet until it is on, warnings aside', () => {
    const log = rootLogger.child('module');
    const c = spies();
    log.debug('a');
    log.info('b');
    log.warn('c');
    expect([c.debug.mock.calls.length, c.info.mock.calls.length, c.warn.mock.calls.length]).toEqual([0, 0, 1]);
  });

  it('reaches a logger made before it was read, both ways', () => {
    const log = rootLogger.child('module').child('part');
    const c = spies();
    rootLogger.setEnabled(true);
    log.debug('a');
    log.info('b');
    rootLogger.setEnabled(false);
    log.debug('c');
    log.info('d');
    expect([c.debug.mock.calls.length, c.info.mock.calls.length]).toEqual([1, 1]);
  });
});
