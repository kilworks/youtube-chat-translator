/**
 * The forms a reader pastes on Discord. Nothing here sends anything: the text
 * goes to the clipboard and the reader posts it. In English whatever the
 * interface, because the forum is, and because the server's bot reads the
 * language codes in "Its language" and "Read in" to call the right reviewers.
 */
export type ReportReason = 'Wrong meaning' | 'Slang' | 'Wrong language' | 'Name translated';

export interface ReportLine {
  original: string;
  translated: string;
  /** Detected language of the line, `auto` when unknown. */
  from: string;
  to: string;
  provider: string;
}

/**
 * A link as people type it, with neither https nor a path (`example.com`, `abc.gg?x=1`), or an
 * e-mail address. Any ending counts, unlike the short list the engine's text goes through: a word
 * lost to a missing space ("ok.so") is still in front of the reader, a public link is not undone.
 * Scripts that glue words together stay out of it, or a whole Japanese sentence went with the link.
 */
const BARE_LINK =
  /[\w.+-]*@?(?:[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}_-]+\.)+[a-z]{2,}(?![a-z0-9])(?:[/?#:]\S*)?/giu;

/** What a public post must not carry: who was mentioned, and links, which the server's filter may block. */
function publicText(text: string, names: readonly string[] = []): string {
  // A name of the original first: glued to a Japanese sentence, it took the sentence with it.
  return names
    // Not the @ of an address: "bob@gmail.com" and "@stream.tv" go out whole, as links.
    .reduce((t, name) => t.replace(new RegExp(String.raw`(?<![\w.+-])[@＠]${name.replace(/[^\p{L}\p{M}\p{N}_]/gu, String.raw`\$&`)}(?![a-z0-9_]|\.[a-z0-9])`, 'giu'), KNOWN), text)
    .replace(BARE_LINK, '[link]')
    .replace(/\S*(?:https?:\/\/|www\.|\.[a-z]{2,}\/)\S*/gi, '[link]')
    // Marks, symbols and joiners too: "@하늘★별" left its end, a Thai or Hindi name its vowels.
    .replace(/[@＠][\p{L}\p{M}\p{N}\p{S}\p{Cf}_.・·-]+/gu, '@user')
    .replaceAll(KNOWN, '@user')
    .replace(/\s+/g, ' ')
    .trim();
}
const KNOWN = '\uE002';

/** The names a line mentions, longest first: whole, and their Latin part when more is glued on. */
const namesIn = (line: string): string[] =>
  [...line.replace(BARE_LINK, ' ').matchAll(/[@＠]((?:[a-z0-9_]{2,})?)([\p{L}\p{M}\p{N}_]*)/giu)].flatMap((m) => [m[1]! + m[2]!, m[1]!]).filter(Boolean).sort((a, b) => b.length - a.length);

export function langLabel(code: string): string {
  if (!code || code === 'auto') return 'unknown';
  try {
    return `${new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code} (${code})`;
  } catch {
    return `${code} (${code})`;
  }
}

export function translationReport(l: ReportLine, reason: ReportReason, better: string, product: string): string {
  const names = namesIn(l.original);
  return [
    `Original line: ${publicText(l.original)}`,
    `Its language: ${langLabel(l.from)}`,
    `Read in: ${langLabel(l.to)}`,
    `What you got: ${publicText(l.translated, names)}`,
    `What it should say: ${publicText(better, names)}`,
    `Problem: ${reason}`,
    `Engine: ${l.provider}`,
    `Version: ${product}`,
  ].join('\n');
}

/** Copies, then opens the forum. False when the browser refused the clipboard: the caller shows the text instead. */
export async function copyAndOpen(text: string, url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  window.open(url, '_blank', 'noopener');
  return true;
}
