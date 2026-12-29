/**
 * The rows whose translation is being asked of the worker, until its answer: not ones left alone (index.ts).
 * Kept here and not written on the row: each write to the site's page is work for it, on every line.
 * Each question says whether its answer is still wanted: one that will be thrown away holds no row.
 */
const asking = new WeakMap<Element, Set<() => boolean>>();

export const isAsking = (row: Element): boolean => [...(asking.get(row) ?? [])].some((wanted) => wanted());

/** `answer`, with `row` counted as waiting for it while it is `wanted`. */
export async function whileAsking<T>(row: Element, wanted: () => boolean, answer: Promise<T>): Promise<T> {
  const questions = asking.get(row) ?? new Set();
  asking.set(row, questions.add(wanted));
  try {
    return await answer;
  } finally {
    questions.delete(wanted);
  }
}
