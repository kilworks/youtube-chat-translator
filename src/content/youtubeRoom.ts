/**
 * The language a live is spoken in.
 *
 * The chat document of a YouTube live states none (no `lang`, nothing per row, recon
 * 2026-12-18), so it is unknown: compose 'auto' then writes English and the pipeline keeps no
 * home language. Asynchronous and keyed by live, the shape the sister extensions ask their
 * platform with, so a source found later needs no caller change.
 */
export function channelLanguage(_live: string): Promise<string | undefined> {
  return Promise.resolve(undefined);
}
