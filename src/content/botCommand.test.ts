import { describe, expect, it } from 'vitest';
import { isBareCommand } from './botCommand';

describe('bare bot commands', () => {
  it.each(['!points', '!slots 332', '!gamble all', '!watchtime', '!zar', '/me'])('%s is skipped', (t) => {
    expect(isBareCommand(t)).toBe(true);
  });

  it.each(['!jacinta eso te pasa por bocon', 'no vas a jugar?', '!!! wow que golazo', 'hola !points'])(
    '%s is not a bare command',
    (t) => expect(isBareCommand(t)).toBe(false),
  );
});
