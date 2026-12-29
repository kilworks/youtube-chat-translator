import { useRef, useState } from 'preact/hooks';
import { useOnLeave } from '../useOnLeave';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** What it returns is awaited: once answered, the box shows the saved value again. */
  onCommit: (v: number) => unknown;
}

/**
 * A whole number, saved when the reader is done with it.
 *
 * It used to save on every keystroke: clearing the box posted 0, which the schema
 * refuses ("Not saved."), and typing 15000 saved 1, 15, 150 and 1500 on the way.
 * The text is held here, shown invalid while it is out of range or empty, saved on
 * change (blur, Enter, the spinner) and put back to the saved value when it cannot be.
 *
 * A page that closes sends no change (Firefox sends one, right after pagehide, left out like the rest):
 * a higher number is saved then. A lower one is not, it may be
 * half typed: 180 on the way to 18000 would delete most of the cache, 10 on the way to 1000 hold the chat back.
 */
export function NumberInput({ label, value, min, max, step, onCommit }: Props) {
  /** Only while the reader types. The rest of the time the box shows what is saved. */
  const [draft, setDraft] = useState<string>();
  const text = draft ?? String(value);
  const n = Number(text);
  const valid = text.trim() !== '' && Number.isInteger(n) && n >= min && n <= max;
  const sent = useRef<string | undefined>(undefined);
  async function save(): Promise<void> {
    if (!valid || text === sent.current) return setDraft(undefined);
    sent.current = text;
    await onCommit(n);
    // Unless the reader went on typing meanwhile.
    setDraft((d) => (d === text ? undefined : d));
  }
  useOnLeave(() => {
    if (draft !== undefined && draft !== sent.current && valid && n > value) onCommit(n);
    sent.current = text;
  });
  return (
    <input
      aria-label={label}
      type="number"
      class="kt-input"
      min={min}
      max={max}
      step={step}
      value={text}
      aria-invalid={draft === undefined || valid ? undefined : true}
      onInput={(e) => {
        sent.current = undefined;
        setDraft((e.target as HTMLInputElement).value);
      }}
      onChange={() => void save()}
      onBlur={() => {
        if (!valid || n === value) setDraft(undefined);
      }}
    />
  );
}
