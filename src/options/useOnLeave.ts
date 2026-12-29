import { useEffect, useRef } from 'preact/hooks';

/** Run `save` when the page closes: neither a pending timer nor the change event of a focused field comes then. */
export function useOnLeave(save: () => void): void {
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    const leave = (): void => latest.current();
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);
}
