/* The RE5 pause menu on the left, the page on the right, the credits at the bottom. */
import { useEffect, useState } from 'react';
import { AV, DC, TW, YT, Icon, extLink, useSite } from './ui.jsx';

const LINES = ['Seven minutes. Seven minutes is all I can spare to play with you.', 'Complete global saturation.', 'Your future hinges upon this fight.', 'Just accept your fate!', 'There’s no point in hiding.', 'You’re merely postponing the inevitable!'];

function NavLink({ id, href, icon, label, external }) {
  const { page } = useSite();
  return (
    <a href={href} aria-current={page === id ? 'page' : undefined} {...(external ? extLink : {})}>
      <Icon n={icon} /><span>{label}</span>{external && <span className="ext">↗</span>}
    </a>
  );
}

function Quip() {
  const [line, setLine] = useState(LINES[0]);
  useEffect(() => setLine(LINES[Math.floor(Math.random() * LINES.length)]), []);
  return <figure className="quote"><blockquote>{line}</blockquote><figcaption>Albert Wesker</figcaption></figure>;
}

export default function Layout({ children }) {
  const { pre } = useSite();
  return (
    <div className="shell">
      <aside className="side">
        <a className="brand" href={pre || './'}><img src={AV} alt="" width="48" height="48" /><span><b>UROWESK</b></span></a>
        <p className="group">Channel</p>
        <nav className="menu" aria-label="Channel">
          <NavLink id="home" href={pre || './'} icon="home" label="Home" />
          <NavLink id="videos" href={(pre || './') + '#videos'} icon="play" label="Videos" />
          <NavLink id="yt" href={YT} icon="play" label="YouTube" external />
          <NavLink id="tw" href={TW} icon="twitch" label="Twitch" external />
          <NavLink id="dc" href={DC} icon="discord" label="Discord" external />
        </nav>
        <p className="group">Uro app</p>
        <nav className="menu" aria-label="Uro">
          <NavLink id="uro" href={pre + 'uro/'} icon="shades" label="Uro" />
          <NavLink id="web" href={pre + 'uro/web/'} icon="monitor" label="Use in browser" />
          <NavLink id="adepts" href={pre + 'uro/adepts/'} icon="skull" label="Adepts" />
          <NavLink id="dl" href={pre + 'uro/download'} icon="down" label="Download" />
        </nav>
        <Quip />
      </aside>
      <main>
        {children}
        <footer>
          <p>© UroWesk · <a href={YT} {...extLink}>YouTube</a> · <a href={TW} {...extLink}>Twitch</a> · <a href={DC} {...extLink}>Discord</a> · <a href={pre + 'guides/dbd-win-streak/'}>Win streak guide</a> · <a href={pre + 'privacy/'}>Privacy</a></p>
          <p>Uro gets codes from <a href="https://www.dbdcoupons.com/" {...extLink}>DBD Coupons</a>, queue times from <a href="https://www.deadbyqueue.com/" {...extLink}>Dead by Queue</a>, perks, items and the Shrine from <a href="https://dbd.tricky.lol/" {...extLink}>dbd.tricky.lol</a>, and portraits and icons from the <a href="https://deadbydaylight.wiki.gg/" {...extLink}>Dead by Daylight Wiki</a>.</p>
          <p>Fan project. Not affiliated with or endorsed by Behaviour Interactive or Capcom. Dead by Daylight, Resident Evil, Albert Wesker and their characters belong to their respective owners; game art is used under Behaviour’s fan-content guidelines.</p>
        </footer>
      </main>
    </div>
  );
}
