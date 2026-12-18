/**
 * The language a room is spoken in.
 *
 * YouTube is the mainland China service: a room states no language anywhere on the page, and
 * the chat read live is Chinese. Asynchronous and keyed by room, the shape the sister
 * extensions ask their platform with, so a room that ever states one needs no caller change.
 */
export function channelLanguage(_room: string): Promise<'zh'> {
  return Promise.resolve('zh');
}
