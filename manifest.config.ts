import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

const isFirefox = process.env.BROWSER === 'firefox';

export default defineManifest({
  manifest_version: 3,
  name: '__MSG_extName__',
  short_name: 'Chat Translator',
  version: pkg.version,
  // The name and blurb both stores show in SEARCH RESULTS, served in the
  // reader's browser language from public/_locales. Organic search is where 60%
  // of new users come from, and a Turkish reader looking for "sohbet çevirici"
  // never matches an English sentence. The name keeps the brand first, "YouTube" is
  // the query people actually type, then adds the generic query of each
  // language, from store/keywords.json.
  //
  // The English message must stay in step with `description` in package.json,
  // which is what npm and the repo show. locales.test.ts asserts they match.
  default_locale: 'en',
  description: '__MSG_extDescription__',
  icons: {
    16: 'public/icons/icon16.png',
    32: 'public/icons/icon32.png',
    48: 'public/icons/icon48.png',
    128: 'public/icons/icon128.png',
  },
  action: {
    default_popup: 'src/popup/index.html',
    default_icon: {
      16: 'public/icons/icon16.png',
      32: 'public/icons/icon32.png',
    },
    default_title: 'Chat Translator for YouTube',
  },
  options_ui: {
    page: 'src/options/index.html',
    open_in_tab: true,
  },
  background: isFirefox
    ? ({ scripts: ['src/background/index.ts'], type: 'module' } as unknown as { service_worker: string })
    : { service_worker: 'src/background/index.ts', type: 'module' },
  content_scripts: [
    {
      // The chat documents only: /live_chat (an iframe of the watch page, or the pop-out) and
      // /live_chat_replay, which this pattern covers too. all_frames reaches the iframe.
      matches: ['https://www.youtube.com/live_chat*'],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
      all_frames: true,
    },
  ],
  // DEUX ET PAS QUATRE. Chrome accepte quatre raccourcis suggeres, et chacun
  // pris est un raccourci retire au navigateur et aux autres extensions. Ces
  // deux-la sont les seuls gestes qu'on veut faire sans quitter le champ de
  // saisie pendant qu'un direct defile ; le reste se regle sur une page qu'on
  // ouvre une fois. Alt plutot que Ctrl ou Cmd : Ctrl+T ouvre un onglet et
  // Cmd+W ferme la fenetre, et un raccourci qui se dispute avec le navigateur
  // est un raccourci que personne ne garde.
  commands: {
    'toggle-translation': {
      // The same shortcut as the Twitch build, where plain Alt+T is the site's theater mode.
      suggested_key: { default: 'Alt+Shift+T' },
      description: 'Turn chat translation on or off',
    },
    'toggle-compose': {
      suggested_key: { default: 'Alt+W' },
      description: 'Turn the compose preview on or off',
    },
  },
  // `scripting` : reinjecter le script de contenu dans les onglets YouTube deja
  // ouverts a l'installation et a chaque mise a jour. Sans lui, une mise a jour
  // laissait chaque onglet ouvert muet jusqu'a un rechargement que rien ne
  // demandait. Pas d'avertissement de plus : l'acces a www.youtube.com est deja accorde.
  permissions: ['storage', 'alarms', 'scripting'],
  host_permissions: [
    'https://www.youtube.com/*',
    'https://translate.googleapis.com/*',
    'https://api-free.deepl.com/*',
    'https://api.deepl.com/*',
    'https://api.mymemory.translated.net/*',
  ],
  // Aucune ressource exposee aux pages du site. Le script de contenu est
  // re-bundle en un seul fichier autonome par `scripts/bundle-content.ts`, la
  // feuille de style y est inline par `?inline`, et ses 22 `url()` sont des SVG
  // `data:`. Mesure du 2026-08-30 sur le bundle construit : zero `getURL`, zero
  // `chrome-extension`, zero import dynamique, zero reference a une icone. Rien
  // n'etait donc joignable pour une raison. Ce qui restait listé donnait a
  // n'importe quel script d'une page www.youtube.com une URL stable a interroger pour
  // confirmer que l'extension est installee.
  ...(isFirefox && {
    browser_specific_settings: {
      gecko: {
        id: 'youtube-translator@pkkls.dev',
        // Firefox 127 is the first to grant host_permissions at install: before it nothing is
        // translated and nothing says why. 128 is the first with world: 'MAIN', used to write.
        strict_min_version: '128.0',
        // Required by AMO for new submissions/versions. The extension transmits chat
        // message text (website content) to the user-selected translation provider:
        // nothing else; no analytics, no accounts. On-device mode transmits nothing.
        // Usage statistics need optional technicalAndInteraction back here, once GA_MEASUREMENT_ID is set.
        data_collection_permissions: { required: ['websiteContent'] },
      },
    },
  }),
  // Chrome 111+: the popup and options stylesheets (Tailwind 4) use color-mix() and
  // lab(), which Chrome 110 and older drop, and every tinted background goes with them.
  ...(!isFirefox && { minimum_chrome_version: '111' }),
} as Parameters<typeof defineManifest>[0]);
