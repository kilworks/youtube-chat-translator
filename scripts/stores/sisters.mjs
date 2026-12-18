/**
 * Listings that belong to the sister extensions. They are public (store URLs), and an id or a
 * slug inherited from a shell that publishes them would upload this product over one of them.
 */
const SISTER_IDS = [
  'nkkjmbkmacbdkboijmnhjnblcaiclhni', // Kick Chat Translator, Chrome
  'cbfmiinjkceibkpdodaegnmpbeiempib', // Twitch Chat Translator, Chrome
  'kick-chat-translator', // Kick, AMO
  'twitch-chat-translator-pkkls', // Twitch, AMO
  'twitch-chat-translator',
  'djahhidpfdeeppcjcpmmbkjhfdkhjmia', // Douyin Chat Translator, Chrome
  'douyin-chat-translator', // Douyin, AMO
  'eafomclgcpopmplgmhkhfbdljffolmnf', // Bilibili Chat Translator, Chrome
  'bilibili-chat-translator', // Bilibili, AMO
  'gadeogiimembkjpkgdbnnokgcabfcohc', // SOOP Chat Translator, Chrome
  'soop-chat-translator', // SOOP, AMO
];

/** The sister listing a value names (an id, a slug or a URL holding one), or null. */
export function sisterListing(value) {
  const v = String(value ?? '').toLowerCase();
  return v ? SISTER_IDS.find((id) => v === id || v.includes(`/${id}`)) ?? null : null;
}
