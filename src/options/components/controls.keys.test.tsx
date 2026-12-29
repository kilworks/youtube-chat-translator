import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import type { VNode } from 'preact';
import { Segmented } from './Segmented';

/** The keys of a radio group. */
let host: HTMLDivElement | undefined;

function mount(node: VNode): HTMLDivElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  render(node, host);
  return host;
}

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = undefined;
});

it('keeps the arrows, Home and End from scrolling the page, and leaves other keys alone', () => {
  const onChange = vi.fn();
  const options = ['a', 'b', 'c'].map((v) => ({ value: v, label: v }));
  const el = mount(<Segmented label="s" value="a" options={options} onChange={onChange} />);
  const first = el.querySelector<HTMLElement>('[role="radio"]')!;
  const press = (key: string, extra: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
    first.dispatchEvent(e);
    return e.defaultPrevented;
  };
  for (const [key, to] of [['ArrowRight', 'b'], ['ArrowDown', 'b'], ['ArrowLeft', 'c'], ['ArrowUp', 'c'], ['Home', 'a'], ['End', 'c']] as const) {
    expect(press(key)).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(to);
  }
  onChange.mockClear();
  expect(press('Tab')).toBe(false);
  expect(press('ArrowLeft', { altKey: true })).toBe(false);
  expect(onChange).not.toHaveBeenCalled();
});
