import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChannelPause } from '~/shared/channelLang';
import { defaultSettings, type Settings } from '~/shared/settings';
import type { mountFloatingBar } from './injector';
import { pickInjectionTarget } from './selectors';
import { youtubeChat, messageRow } from './youtubeFixtures';

/**
 * What the content script does with a tab nobody is looking at, a copy that was
 * replaced, and a page with no chat on it. Same harness as index.relais.test.ts.
 */

const recues: string[] = [];
/** The live each line was read under, with the copy of the script that read it. */
const salles: string[] = [];
const ecrits: (Partial<Settings> & { pause?: ChannelPause })[] = [];
let nom = '';
/** Holds the settings back, as a service worker that is waking up does. */
let avantReglages = Promise.resolve();
let enPause: string[] = [];
let demarrage: Settings['startMode'] = defaultSettings().startMode;
let annoncer: (s: Settings) => void = () => undefined;
let ecoute: (m: { type: string }, from: unknown, reply: (r: unknown) => void) => unknown = () => undefined;
const reglages = (): Settings => ({ ...defaultSettings(), enabled: true, pausedChannels: enPause, startMode: demarrage, rememberChannelLang: true });

vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => avantReglages.then(reglages),
  patchSettings: (p: Partial<Settings>, pause?: ChannelPause) => {
    ecrits.push(pause ? { ...p, pause } : p);
    return Promise.resolve(defaultSettings());
  },
  watchSettings: (cb: (s: Settings) => void) => {
    annoncer = cb;
    return () => undefined;
  },
}));
/** What the bar calls when the reader uses it. */
let barre: Parameters<typeof mountFloatingBar>[2];
vi.mock('./injector', async (orig) => {
  const vrai = await orig<{ mountFloatingBar: typeof mountFloatingBar }>();
  return {
    ...vrai,
    mountFloatingBar: (...a: Parameters<typeof vrai.mountFloatingBar>) => {
      barre = a[2];
      return vrai.mountFloatingBar(...a);
    },
  };
});
vi.mock('./pipeline', () => ({
  TranslationPipeline: class {
    private readonly copie = nom;
    setChannelLang(): void {}
    updateSettings(): void {}
    resetLangBlocked(): void {}
    reapplyBlocked(): void {}
    onWordlessRow(): void {}
    dispose(): void {}
    recentDecisions(): unknown[] {
      return [];
    }
    onDomMessage(m: { text: string; channel: string }): Promise<void> {
      salles.push(`${this.copie}:${m.channel}`);
      recues.push(`${this.copie}:${m.text}`);
      return Promise.resolve();
    }
  },
}));

const rangee = (texte: string, i: number): string => messageRow(texte, `pseudo${i}`);
const liste = (): Element => document.querySelector('yt-live-chat-item-list-renderer #items')!;
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function injecter(copie: string): Promise<void> {
  nom = copie;
  vi.resetModules();
  await import('./index');
  await attendre(50);
}

function page(chemin: string): void {
  vi.stubGlobal('chrome', {
    runtime: { id: 'kt', onMessage: { addListener: (fn: typeof ecoute) => void (ecoute = fn) }, getURL: (p: string) => p },
  });
  history.replaceState(null, '', chemin);
  document.body.innerHTML = youtubeChat(rangee('hola amigo que tal', 0));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  recues.length = 0;
  salles.length = 0;
  ecrits.length = 0;
  enPause = [];
  avantReglages = Promise.resolve();
  demarrage = defaultSettings().startMode;
  sessionStorage.clear();
  history.replaceState(null, '', '/');
});

describe('a tab that is hidden and paused', () => {
  it('stops reading the chat, and takes in what came meanwhile when it is shown again', async () => {
    page('/live_chat?is_popout=1&v=kt_cache001');
    await injecter('a');
    recues.length = 0;
    const masque = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    liste().insertAdjacentHTML('beforeend', rangee('une ligne pendant que l onglet dort', 1));
    await attendre(60);
    expect(recues, 'the observer is disconnected while hidden').toEqual([]);

    masque.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await attendre(60);
    expect(recues.filter((r) => r.includes('une ligne pendant que l onglet dort')), 'read once, not by the reset then by the retry').toHaveLength(1);
  });

  it('is still at the newest message when it is shown again, a translation having landed meanwhile', async () => {
    page('/live_chat?is_popout=1&v=kt_cache002');
    const scroller = document.querySelector<HTMLElement>('yt-live-chat-item-list-renderer #item-scroller')!;
    // Who follows the list, among those who watch a size.
    const following = new Set<{ cb: () => void }>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(readonly cb: () => void) {}
        observe(el: Element): void {
          if (el === scroller) following.add(this);
        }
        unobserve(): void {}
        disconnect(): void {
          following.delete(this);
        }
      },
    );
    let height = 1000;
    let top = 500;
    Object.defineProperties(scroller, {
      scrollHeight: { get: () => height },
      clientHeight: { get: () => 500 },
      scrollTop: { get: () => top, set: (v: number) => (top = Math.min(v, height - 500)) },
    });
    await injecter('a');
    const masque = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    height = 1340;
    masque.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    for (const f of following) f.cb();
    expect(scroller.scrollTop).toBe(840);
  });
});

const chat = (v: string): string => `/live_chat?is_popout=1&v=${v}`;
const SANS_NOM = '/live_chat?continuation=xyz';
const aller = (chemin: string): void => {
  history.replaceState(null, '', chemin);
  dispatchEvent(new PopStateEvent('popstate'));
};

describe('a live opened while it is paused', () => {
  it('is not read, and gives the lines on screen when it is resumed', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_pause001'));
    await injecter('p');
    const lues = (): string[] => recues.filter((r) => r.startsWith('p:'));
    expect(lues(), 'nothing reads a paused chat').toEqual([]);

    enPause = [];
    annoncer(reglages());
    await attendre(60);
    expect(lues()).toEqual(['p:hola amigo que tal']);
  });
});

describe('a live waiting for a manual start', () => {
  it('translates the lines already on screen once it is started', async () => {
    demarrage = 'manual';
    page(chat('kt_manuel01'));
    await injecter('m');
    const lues = (): string[] => recues.filter((r) => r.startsWith('m:'));
    expect(lues(), 'nothing reads a chat that waits').toEqual([]);

    let reponse: unknown;
    ecoute({ type: 'start.set' }, {}, (r) => (reponse = r));
    await attendre(60);
    expect(reponse).toEqual({ waiting: false });
    expect(lues()).toEqual(['m:hola amigo que tal']);
  });
});

// YouTube gives every live's chat its own document, which outlives the change of address by up to two seconds.
describe('a chat whose address names another live, or none', () => {
  it.each([
    ['another live', chat('kt_pause001')],
    ['no live', SANS_NOM],
  ])('keeps its live and goes on reading (%s)', async (_, ailleurs) => {
    demarrage = 'manual';
    enPause = ['kt_pause001'];
    page(chat('kt_manuel02'));
    await injecter('q');
    ecoute({ type: 'start.set' }, {}, () => undefined);
    await attendre(60);
    recues.length = 0;
    aller(ailleurs);
    liste().insertAdjacentHTML('beforeend', rangee('que buena partida', 8));
    await attendre(60);
    expect(recues.filter((x) => x.startsWith('q:'))).toEqual(['q:que buena partida']);
  });
});

/** The chat of a channel page: its own address holds no video id, and the page around it is asked. */
const pageAutour = (chemin: string): void => void vi.stubGlobal('top', { location: { href: `https://www.youtube.com${chemin}` } });

// Measured 2026-12-24: `/@handle/live` keeps its address and never names its live. A name that comes later is
// the next live's, 0.9 to 1.6 s before the old chat goes.
describe('a chat opened on a page that never names its live, once the address names another one', () => {
  const lues = (): string[] => recues.filter((r) => r.startsWith('n:'));
  /** The reader clicks another live: its address comes, and one more line of the old chat. */
  async function cliquerAilleurs(): Promise<void> {
    ecrits.length = 0;
    recues.length = 0;
    salles.length = 0;
    pageAutour('/watch?v=kt_suivant1');
    dispatchEvent(new PopStateEvent('popstate'));
    liste().insertAdjacentHTML('beforeend', rangee('que buena partida', 8));
    await attendre(600);
  }
  async function ouvrir(): Promise<void> {
    page(SANS_NOM);
    pageAutour('/@quelquun/live');
    await injecter('n');
    await vi.waitFor(() => expect(document.querySelector('#kt-floating-bar')).not.toBeNull());
  }

  it('keeps a pause to itself', async () => {
    await ouvrir();
    barre.onToggle(false);
    expect(ecrits).toEqual([{ pause: { slug: 'live', on: true } }]);
    enPause = ['live'];
    annoncer(reglages());
    await cliquerAilleurs();
    expect(ecrits, 'nothing is written for the next live').toEqual([]);
    expect(lues(), 'the old chat stays paused').toEqual([]);

    enPause = [];
    annoncer(reglages());
    await attendre(60);
    expect(lues()).toEqual(['n:que buena partida']);
    expect(salles).toEqual(['n:live']);
  });

  it('keeps a manual start to itself', async () => {
    demarrage = 'manual';
    await ouvrir();
    ecoute({ type: 'start.set' }, {}, () => undefined);
    await cliquerAilleurs();
    expect(JSON.parse(sessionStorage.getItem('kt-started-channels')!)).toEqual(['live']);
    expect(ecrits).toEqual([]);
    expect(lues()).toEqual(['n:que buena partida']);
    expect(salles).toEqual(['n:live']);
  });

  it('keeps the language picked to itself', async () => {
    await ouvrir();
    barre.onTargetLang('de');
    expect(ecrits).toMatchObject([{ channelLangs: { live: 'de' } }]);
    await cliquerAilleurs();
    expect(ecrits).toEqual([]);
    expect(lues()).toEqual(['n:que buena partida']);
    expect(salles).toEqual(['n:live']);
  });

  it('is not renamed by an address that changes while the settings are still loading', async () => {
    page(SANS_NOM);
    pageAutour('/@quelquun/live');
    let repondre!: () => void;
    avantReglages = new Promise((ok) => (repondre = ok));
    await injecter('w');
    pageAutour('/watch?v=kt_suivant1');
    repondre();
    await vi.waitFor(() => expect(recues).toContain('w:hola amigo que tal'));
    expect(salles.filter((x) => x.startsWith('w:'))).toEqual(['w:live']);
  });
});

describe('a copy that was replaced', () => {
  it('takes its document listeners with it', async () => {
    page('/live_chat?is_popout=1&v=kt_vie00001');
    const signaux: AbortSignal[] = [];
    const add = document.addEventListener.bind(document);
    vi.spyOn(document, 'addEventListener').mockImplementation(((type: string, fn: EventListener, opt?: AddEventListenerOptions) => {
      if (type === 'visibilitychange' && opt?.signal) signaux.push(opt.signal);
      return add(type, fn, opt);
    }) as typeof document.addEventListener);
    await injecter('premiere');
    await injecter('seconde');
    // The first copy notices it was replaced on its next mutation.
    liste().insertAdjacentHTML('beforeend', rangee('encore une ligne', 2));
    await attendre(80);
    expect(signaux).toHaveLength(2);
    expect(signaux[0]!.aborted).toBe(true);
    expect(signaux[1]!.aborted).toBe(false);
  });
});

describe('a page with no chat', () => {
  it('does not start the bar search loop on the home page', async () => {
    page('/');
    document.body.innerHTML = '<main>home</main>';
    const attentes = vi.spyOn(globalThis, 'setTimeout');
    await injecter('accueil');
    expect(attentes.mock.calls.filter((c) => c[1] === 400)).toEqual([]);
  });

  it('does not put the 58 KB stylesheet in a page with no chat, and does on a channel', async () => {
    document.getElementById('kt-inject-style')?.remove();
    page('/');
    document.body.innerHTML = '<main>home</main>';
    await injecter('accueil');
    expect(document.querySelector('style#kt-inject-style')).toBeNull();
    page('/live_chat?is_popout=1&v=kt_style001');
    await injecter('chaine');
    expect(document.querySelector('style#kt-inject-style')).not.toBeNull();
  });
});

describe('a word taken off the blocked list', () => {
  it('gives the lines it hid to be translated, not only to be seen', async () => {
    const mots = (blockedKeywords: string[]): void => annoncer({ ...reglages(), pauseWhenHidden: false, blockedKeywords });
    page(chat('kt_mots0001'));
    await injecter('a');
    mots(['hola']);
    await attendre(20);
    recues.length = 0;
    mots(['autre']);
    mots([]);
    await attendre(20);
    expect(recues).toEqual(['a:hola amigo que tal', 'a:hola amigo que tal']);
    // A line that has its answer is not asked again.
    recues.length = 0;
    pickInjectionTarget(document.querySelector('[data-kt-id]')!).setAttribute('title', 'why');
    mots(['autre']);
    await attendre(20);
    expect(recues).toEqual([]);
  });
});
