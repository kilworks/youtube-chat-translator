import { describe, expect, it } from 'vitest';
import { HANDLE_SOURCE } from './handle';

/** The handle read after the first `@` of a line, or undefined. */
const handleIn = (line: string): string | undefined => new RegExp(`@(${HANDLE_SOURCE})`, 'u').exec(line)?.[1];

describe('handle rule', () => {
  it.each([
    ['@viewer-one merci', 'viewer-one'],
    ['@el.toro merci', 'el.toro'],
    ['@josé_luis merci', 'josé_luis'],
    ['@a·b merci', 'a·b'],
    ['@たなか太郎 ありがとう', 'たなか太郎'],
    ['@राहुल धन्यवाद', 'राहुल'],
    ['@सोनू धन्यवाद', 'सोनू'],
    ['@user99 hi', 'user99'],
    ['@55 hi', '55'],
    ['@_bob hi', '_bob'],
  ])('reads %s', (line, handle) => {
    expect(handleIn(line)).toBe(handle);
  });

  // Kana, Han, Hangul and Thai are written without spaces: a Latin or digit handle stops there.
  it.each([
    ['@viewer1ありがとう', 'viewer1'],
    ['@Bob你好吗', 'Bob'],
    ['@user안녕하세요', 'user'],
    ['@bobขอบคุณ', 'bob'],
    ['@123ありがとう', '123'],
  ])('stops %s where a script without spaces starts', (line, handle) => {
    expect(handleIn(line)).toBe(handle);
  });

  it('keeps every letter of a handle that starts in another script', () => {
    expect(handleIn('@たなかabc ok')).toBe('たなかabc');
    expect(handleIn('@김철수abc ok')).toBe('김철수abc');
  });

  it('allows one separator between two letters or digits', () => {
    expect(handleIn('@bob...merci beaucoup')).toBe('bob');
    expect(handleIn('@Bob...안녕')).toBe('Bob');
    expect(handleIn('@a--b')).toBe(undefined);
    expect(handleIn('@ab--cd')).toBe('ab');
    expect(handleIn('merci @viewer-one.')).toBe('viewer-one');
    expect(handleIn('merci @viewer-one- ok')).toBe('viewer-one');
  });

  it('reads `_` like a letter: doubled or last, it belongs to the handle', () => {
    expect(handleIn('@bob__x hi')).toBe('bob__x');
    expect(handleIn('@bob_ ok')).toBe('bob_');
  });

  it('needs two characters', () => {
    expect(handleIn('@5 ok')).toBe(undefined);
    expect(handleIn('@a ok')).toBe(undefined);
    expect(handleIn('@a.')).toBe(undefined);
  });

  it('takes the joiners U+200C and U+200D inside a handle, never at its end', () => {
    expect(handleIn('@علی\u200Cرضا سلام')).toBe('علی\u200Cرضا');
    expect(handleIn('@क्\u200Dष ok')).toBe('क्\u200Dष');
    expect(handleIn('@bob\u200C ok')).toBe('bob');
  });
});
