import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, type Settings } from '~/shared/settings';
import { youtubeChat, messageRow } from './youtubeFixtures';

/**
 * What the content script does with a tab nobody is looking at, a copy that was
 * replaced, and a page with no chat on it. Same harness as index.relais.test.ts.
 */

const recues: string[] = [];
let nom = '';
let enPause: string[] = [];
let demarrage: Settings['startMode'] = defaultSettings().startMode;
let annoncer: (s: Settings) => void = () => undefined;
let ecoute: (m: { type: string }, from: unknown, reply: (r: unknown) => void) => unknown = () => undefined;
const reglages = (): Settings => ({ ...defaultSettings(), enabled: true, pausedChannels: enPause, startMode: demarrage });

vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () => Promise.resolve(reglages()),
  patchSettings: () => Promise.resolve(defaultSettings()),
  watchSettings: (cb: (s: Settings) => void) => {
    annoncer = cb;
    return () => undefined;
  },
}));
vi.mock('./pipeline', () => ({
  TranslationPipeline: class {
    private readonly copie = nom;
    setChannelLang(): void {}
    updateSettings(): void {}
    resetLangBlocked(): void {}
    reapplyBlocked(): void {}
    dispose(): void {}
    recentDecisions(): unknown[] {
      return [];
    }
    onDomMessage(m: { text: string }): Promise<void> {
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
  enPause = [];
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
    expect(recues.some((r) => r.includes('une ligne pendant que l onglet dort'))).toBe(true);
  });
});

const chat = (v: string): string => `/live_chat?is_popout=1&v=${v}`;
const aller = (v: string): void => {
  history.replaceState(null, '', chat(v));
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

describe('going from a live that is on to a paused one', () => {
  it('leaves the paused chat unread until it is resumed', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_actif001'));
    await injecter('q');
    history.replaceState(null, '', chat('kt_pause001'));
    recues.length = 0;
    // The new chat's first line comes before the address poll.
    liste().innerHTML = rangee('buenas noches a todos', 5) + rangee('que buena partida', 6);
    await attendre(60);
    const lues = (): string[] => recues.filter((x) => x.startsWith('q:'));
    expect(lues()).toEqual([]);

    enPause = [];
    annoncer(reglages());
    await attendre(60);
    expect(lues()).toEqual(['q:buenas noches a todos', 'q:que buena partida']);
  });
});

describe('leaving a paused live for one that is on', () => {
  it('does not take the paused chat, still on screen, for the new one', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_pause001'));
    await injecter('r');
    await attendre(600); // one turn of the address poll
    aller('kt_actif001');
    await attendre(60);
    const lues = (): string[] => recues.filter((x) => x.startsWith('r:'));
    expect(lues()).toEqual([]);
    liste().innerHTML = rangee('bonsoir tout le monde', 7);
    await attendre(60);
    expect(lues()).toEqual(['r:bonsoir tout le monde']);
  });

  it('gives the paused chat when the reader comes back and resumes it', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_pause001'));
    await injecter('t');
    await attendre(600);
    for (const v of ['kt_actif001', 'kt_pause001']) {
      aller(v);
      await attendre(60);
    }
    const lues = (): string[] => recues.filter((x) => x.startsWith('t:'));
    expect(lues()).toEqual([]);
    enPause = [];
    annoncer(reglages());
    await attendre(60);
    expect(lues()).toEqual(['t:hola amigo que tal']);
  });
});

describe('going from a translated live to a paused one that reuses the lines', () => {
  const traduire = (row: Element): void => {
    const t = document.createElement('div');
    t.className = 'kt-translation';
    t.textContent = 'hello friend how are you';
    row.querySelector('#content')!.append(t);
  };

  it('takes our translation and our mark off the lines on screen', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_actif001'));
    await injecter('u');
    const row = liste().firstElementChild!;
    traduire(row);
    aller('kt_pause001');
    // The site writes the paused live's message into the same row.
    row.querySelector('#message')!.textContent = 'que buena partida';
    await attendre(60);
    expect(row.querySelector('.kt-translation')).toBeNull();
    expect(row.hasAttribute('data-kt-id')).toBe(false);
  });

  it('takes off an answer that lands after the change', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_actif001'));
    await injecter('v');
    aller('kt_pause001');
    const row = liste().firstElementChild!;
    traduire(row);
    await attendre(60);
    expect(row.querySelector('.kt-translation')).toBeNull();
  });

  it('gives those lines again when the reader goes back before the site changed them', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_actif001'));
    await injecter('w');
    aller('kt_pause001');
    await attendre(600);
    recues.length = 0;
    aller('kt_actif001');
    await attendre(60);
    expect(recues.filter((x) => x.startsWith('w:'))).toEqual(['w:hola amigo que tal']);
  });

  it('gives them again too when a late line of the old live was the first sign of the change', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_actif001'));
    await injecter('aa');
    history.replaceState(null, '', chat('kt_pause001'));
    liste().insertAdjacentHTML('beforeend', rangee('que buena partida', 8));
    await attendre(60);
    recues.length = 0;
    aller('kt_actif001');
    await attendre(60);
    expect(recues.filter((x) => x.startsWith('aa:'))).toContain('aa:hola amigo que tal');
  });

  it('gives the paused live, once resumed, what it wrote into those lines in a hidden tab', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_actif001'));
    await injecter('bb');
    const cache = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    history.replaceState(null, '', chat('kt_pause001'));
    liste().querySelector('#message')!.textContent = 'que buena partida';
    await attendre(600);
    cache.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    recues.length = 0;
    enPause = [];
    annoncer(reglages());
    await attendre(60);
    expect(recues.filter((x) => x.startsWith('bb:'))).toEqual(['bb:que buena partida']);
  });
});

describe('a live paused while the page is already on the next one', () => {
  it('does not hold the lines of the next one back', async () => {
    page(chat('kt_pause001'));
    await injecter('cc');
    const cache = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    history.replaceState(null, '', chat('kt_actif001'));
    liste().innerHTML = rangee('bonsoir tout le monde', 9);
    enPause = ['kt_pause001'];
    annoncer(reglages());
    cache.mockReturnValue(false);
    await attendre(600);
    expect(recues.filter((x) => x.startsWith('cc:'))).toContain('cc:bonsoir tout le monde');
  });
});

describe('a live paused with its translations on screen', () => {
  it('is still known as itself under the next one when a setting draws the lines again', async () => {
    page(chat('kt_pause001'));
    await injecter('dd');
    const t = document.createElement('div');
    t.className = 'kt-translation';
    t.textContent = 'hello friend how are you';
    liste().querySelector('#content')!.append(t);
    enPause = ['kt_pause001'];
    annoncer(reglages());
    await attendre(20);
    aller('kt_actif001');
    recues.length = 0;
    annoncer({ ...reglages(), displayStyle: 'inline' });
    await attendre(60);
    expect(recues.filter((x) => x.startsWith('dd:'))).toEqual([]);
  });
});

describe('a line that reached a paused live just before it was left', () => {
  const quitter = async (copie: string): Promise<string[]> => {
    liste().insertAdjacentHTML('beforeend', rangee('que buena partida', 8));
    await attendre(5);
    aller('kt_actif001');
    // The new live's own line, drawn once the address has changed.
    liste().insertAdjacentHTML('beforeend', rangee('bonsoir tout le monde', 9));
    await attendre(60);
    return recues.filter((x) => x.startsWith(`${copie}:`));
  };

  it('is not taken for the new one, however late it came', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_pause001'));
    await injecter('x');
    await attendre(600);
    expect(await quitter('x')).toEqual(['x:bonsoir tout le monde']);
  });

  it('is not taken for the new one either when it came in a hidden tab', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_pause001'));
    await injecter('y');
    const cache = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    liste().insertAdjacentHTML('beforeend', rangee('buenas noches a todos', 7));
    await attendre(600);
    cache.mockReturnValue(false);
    expect(await quitter('y')).toEqual(['y:bonsoir tout le monde']);
  });

  it('does not hold back a line the new live drew before the address poll saw the change', async () => {
    enPause = ['kt_pause001'];
    page(chat('kt_pause001'));
    await injecter('z');
    history.replaceState(null, '', chat('kt_actif001'));
    liste().innerHTML = rangee('bonsoir tout le monde', 9);
    await attendre(600);
    expect(recues.filter((x) => x.startsWith('z:'))).toEqual(['z:bonsoir tout le monde']);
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
