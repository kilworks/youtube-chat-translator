import { CHANNEL_LANG_MAX, PAUSED_CHANNELS_MAX } from './constants';
import type { Settings } from './settings';

/**
 * Ranger une langue pour une chaine, sans laisser l'objet grossir sans fin.
 *
 * Reecrit la cle meme quand elle existe deja, pour qu'elle reparte en fin de
 * file : l'ordre d'insertion d'un objet JavaScript est celui dans lequel les
 * cles ont ete posees, donc reposer une cle la rajeunit et c'est la plus
 * ancienne VRAIMENT inutilisee qui part.
 */
export function memoriserLangueChaine(
  memoire: Record<string, string>,
  slug: string,
  lang: string,
): Record<string, string> {
  // Coupe parmi les autres : un nom tout en chiffres passe en tete des cles, et
  // la chaine qu'on vient de choisir etait alors la premiere oubliee.
  const autres = Object.entries(memoire).filter(([k]) => k !== slug);
  return Object.fromEntries([...autres.slice(-(CHANNEL_LANG_MAX - 1)), [slug, lang]]);
}

/**
 * Les reglages tels que les lit un onglet ouvert sur `slug`.
 *
 * Une chaine en pause est eteinte, et une chaine dont on a retenu la langue se
 * lit dans celle-ci. Rien n'est ecrit : `targetLang` est partage par tous les
 * onglets, et l'y ecrire en arrivant sur une chaine retraduisait les autres
 * onglets dans la langue de celle-ci.
 */
export function vueDeChaine(s: Settings, slug: string | undefined, started?: ReadonlySet<string>): Settings {
  if (!slug) return s;
  let vue = s;
  if (s.pausedChannels.includes(slug)) vue = { ...vue, enabled: false };
  // Manual start: a channel nobody switched on in this tab stays off, like a paused one.
  if (s.startMode === 'manual' && !started?.has(slug)) vue = { ...vue, enabled: false };
  const retenue = s.rememberChannelLang && Object.hasOwn(s.channelLangs, slug) ? s.channelLangs[slug] : undefined;
  if (retenue && retenue !== s.targetLang) vue = { ...vue, targetLang: retenue };
  return vue;
}

/** One channel paused or resumed: what a tab sends, never the whole list, or two tabs at once undo each other. */
export interface ChannelPause {
  slug: string;
  on: boolean;
}

/** Full: refused, as dropping the oldest would turn that channel back on without a word. */
export function withPause(paused: string[], { slug, on }: ChannelPause): string[] {
  const others = paused.filter((c) => c !== slug);
  if (!on) return others;
  if (others.length >= PAUSED_CHANNELS_MAX) throw new Error('too many paused channels');
  return [slug, ...others];
}
