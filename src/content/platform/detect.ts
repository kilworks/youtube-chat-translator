import { rootLogger } from '~/shared/logger';

const log = rootLogger.child('platform');

/** The chat extensions the shared code asks about. None exists for YouTube: all stay false. */
export interface ChatExtensions {
  seventv: boolean;
  bttv: boolean;
  ffz: boolean;
}

const NONE: ChatExtensions = { seventv: false, bttv: false, ffz: false };

export function detectExtensions(): ChatExtensions {
  return { ...NONE };
}

export function has7TV(): boolean {
  return false;
}

export function refresh7TV(): boolean {
  return false;
}

export function logPlatform(): void {
  log.info('native YouTube chat');
}
