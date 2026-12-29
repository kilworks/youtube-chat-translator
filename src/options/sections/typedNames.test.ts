import { expect, it } from 'vitest';
import { toNames } from './FilterSection';

/** "@@name" was saved as "@name", which no chatter is called: the entry never matched. */
it('drops every @ in front of a name', () => {
  expect(toNames('@@some_user @other')).toEqual(['some_user', 'other']);
  expect(toNames(toNames('@@some_user').join('\n'))).toEqual(toNames('@@some_user'));
});
