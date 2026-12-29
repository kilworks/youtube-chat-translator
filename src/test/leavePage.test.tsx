import { render } from 'preact';
import { useState } from 'preact/hooks';
import { expect, it, vi } from 'vitest';
import { leavePage } from './leavePage';

it('leaves nothing on the page that a late change could draw again', async () => {
  let drawn = 0;
  let late = (): void => undefined;
  function Page() {
    const [n, set] = useState(0);
    late = () => set((x) => x + 1);
    drawn++;
    return <p>{n}</p>;
  }
  vi.stubGlobal('chrome', {});
  const root = document.createElement('div');
  document.body.append(root);
  render(<Page />, root);
  await leavePage();
  late();
  await new Promise((r) => setTimeout(r, 20));
  expect(drawn).toBe(1);
  expect(document.body.childElementCount).toBe(0);
  expect('chrome' in globalThis).toBe(false);
});
