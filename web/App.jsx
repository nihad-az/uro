/* One React tree per page. The build prerenders it to static HTML; the browser hydrates it.
   url = the page's address on urowesk.com (what Cloudflare serves), used for search engines and the sitemap. */
import Layout from './Layout.jsx';
import Home from './Home.jsx';
import Uro from './Uro.jsx';
import Download, { FAQ } from './Download.jsx';
import Adepts from './Adepts.jsx';
import Guide, { GUIDE_FAQ } from './Guide.jsx';
import Privacy from './Privacy.jsx';
import { SiteProvider } from './ui.jsx';

export const PAGES = {
  home: { Page: Home, out: 'index.html', pre: '', url: '/', title: 'UroWesk: Dead by Daylight videos and the Uro win streak tracker', desc: 'UroWesk plays The Mastermind in Dead by Daylight. Watch the latest videos and streams, and get Uro, the free DBD win streak tracker.' },
  uro: { Page: Uro, out: 'uro/index.html', pre: '../', url: '/uro/', title: 'Uro: free Dead by Daylight (DBD) win streak tracker and OBS overlay', desc: 'Free DBD tracker for win streaks, adepts, codes, queue times and the shrine, with hotkeys and an OBS overlay for your stream. Windows and Linux.' },
  // the app itself: scripts/build-web.js makes this page from src/renderer/index.html
  web: { Page: null, out: 'uro/web/index.html', pre: '../../', url: '/uro/web/', title: 'DBD win streak tracker online, in your browser | Uro', desc: 'Track Dead by Daylight win streaks in your browser: killer, survivor, 2v8 and squads, plus adepts, codes, queue times, shrine and random builds. Free, no account.' },
  adepts: { Page: Adepts, out: 'uro/adepts/index.html', pre: '../../', url: '/uro/adepts/', title: 'DBD adept checklist: every killer and survivor | Uro', desc: 'Tick off every adept achievement in Dead by Daylight: all 45 killers and 55 survivors. Saved in your browser, or synced from Steam with the Uro app.' },
  dl: { Page: Download, out: 'uro/download.html', pre: '../', url: '/uro/download', title: 'Download Uro, the DBD streak tracker, for Windows and Linux', desc: 'Download Uro free: Windows installer or portable .exe, Linux .AppImage or .deb. See the screenshots, features, questions and what’s new.' },
  guide: { Page: Guide, out: 'guides/dbd-win-streak/index.html', pre: '../../', url: '/guides/dbd-win-streak/', title: 'How to track a win streak in Dead by Daylight | UroWesk', desc: 'What counts as a win in a DBD streak, why to track each killer separately, how to log trials quickly and how to show your streak in OBS.' },
  privacy: { Page: Privacy, out: 'privacy/index.html', pre: '../', url: '/privacy/', title: 'Privacy | UroWesk', desc: 'What urowesk.com and the Uro app do with your data.' }
};
export const FAQS = { dl: FAQ, guide: GUIDE_FAQ };

export default function App({ page, release, ads }) {
  const { Page, pre } = PAGES[page];
  return <SiteProvider page={page} pre={pre} release={release} ads={ads}><Layout><Page /></Layout></SiteProvider>;
}
