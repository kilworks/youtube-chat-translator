/**
 * Chat bots to ignore by name when "Ignore chat bots" is on: none was seen on YouTube, whose
 * automatic lines are notices without a message. A room's own bot goes in the user's list,
 * `settings.extraBots`.
 */
export const YOUTUBE_BOTS: readonly string[] = [];
export const COMMON_BOTS = new Set<string>(YOUTUBE_BOTS.map((b) => b.toLowerCase()));
