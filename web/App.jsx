/* One React tree per page. The build prerenders it to static HTML; the browser hydrates it. */
import Layout from './Layout.jsx';
import Home from './Home.jsx';
import Uro from './Uro.jsx';
import Download from './Download.jsx';
import { SiteProvider } from './ui.jsx';

export const PAGES = {
  home: { Page: Home, out: 'index.html', pre: '', title: 'UroWesk · Dead by Daylight, Wesker and Uroboros', desc: 'UroWesk: Dead by Daylight videos with The Mastermind, and Uro, the free streak tracker from the channel.' },
  uro: { Page: Uro, out: 'uro/index.html', pre: '../', title: 'Uro · Dead by Daylight streak tracker · UroWesk', desc: 'Uro: free Dead by Daylight tracker for win streaks, adepts, codes, queue times and an OBS overlay. Windows and Linux.' },
  dl: { Page: Download, out: 'uro/download.html', pre: '../', title: 'Download Uro · Windows, Linux · UroWesk', desc: 'Download Uro for Windows (installer or portable .exe) and Linux (.AppImage or .deb).' }
};

export default function App({ page, release }) {
  const { Page, pre } = PAGES[page];
  return <SiteProvider page={page} pre={pre} release={release}><Layout><Page /></Layout></SiteProvider>;
}
