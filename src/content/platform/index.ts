/**
 * The platform layer: every coupling to the site the extension runs on goes through here.
 * Selectors, the channel a path names, the chat extensions on the page and the brand.
 * The room language lives in `../youtubeRoom.ts`, the bot list in `~/shared/bots.ts`, the
 * message box write in `~/background/youtubeWrite.ts`.
 */
export * from './youtube';
export * from './detect';
