/* /uro/download.html: the right file for this computer, every file, live screenshots, features, FAQ, changes. */
import { useEffect, useState } from 'react';
import { AppWindow, Counts, Icon, Reveal, Version, useSite } from './ui.jsx';

const STEPS = {
  win: [
    <>Run the installer. If SmartScreen says it protected your PC, click <b>More info</b>, then <b>Run anyway</b> (Uro isn’t code-signed yet).</>,
    <>On the last page, leave <b>Start Uro when Windows starts</b> ticked to have it ready in the tray, hotkeys and all.</>,
    <>Or run the portable <code>.exe</code> from anywhere, nothing to install.</>,
    <>Already have an older Uro? The installer moves you over: your logs and settings stay.</>
  ],
  linux: [
    <>Make the AppImage executable: <code>chmod +x Uro_*.AppImage</code>, then run it.</>,
    <>On Ubuntu or Debian you can install the <code>.deb</code> instead: <code>sudo apt install ./Uro_*.deb</code>.</>,
    <>Uro starts with your computer, in the tray. Turn it off in Settings › This computer.</>,
    <>Some distros need <code>libfuse2</code> for AppImages.</>
  ]
};
const SHOTS = [
  ['log', 'wide', 'Log', 'One-click logging, the liquid streak ring, today and your last trials.'],
  ['streaks', '', 'Streaks', 'Every killer’s current and best streak, including the ones you brought in.'],
  ['squads', '', 'Squads', 'A streak for each group of teammates.'],
  ['duo', '', '2v8', 'The duo streak with your partner’s killer.'],
  ['custom', '', 'Custom theme', 'Your own colours. Your main stays in the menu.'],
  ['codes', '', 'Codes', 'Active codes as supply cases. Open one to copy it.'],
  ['queues', '', 'Queue times', 'Every region, both roles, bonuses and events.'],
  ['adepts', '', 'Adepts', 'All killers and survivors. Steam ticks off yours.'],
  ['overlay', '', 'OBS overlay', 'Preview and copy the overlay link.'],
  ['survivor', '', 'Survivor main', 'Themed after Nea, with survivor goals.'],
  ['uro', '', 'Uroboros', 'Select The Mastermind. Things escalate.']
];
const FEATS = [
  ['Win streaks', 'A streak for every killer and survivor, best ever, today, your own win rule. Bring in the streaks you already have.'],
  ['Adepts', 'All 45 killers and 55 survivors. Sync from Steam or tick them yourself.'],
  ['Codes', 'Every active code from DBD Coupons, with alerts for new ones.'],
  ['Queue times', 'Live queues and bloodpoint bonuses per region from Dead by Queue.'],
  ['OBS overlay', 'A live streak card with your character behind the ring.'],
  ['Themes', 'Your main’s colours everywhere, even the cursor, or a custom theme of your own, plus goals for your role.'],
  ['Randomizer', 'Random killer or survivor builds with icons. Lock the killer (and their power), any perk or item, and randomize the rest.'],
  ['Shrine of Secrets', 'The current shrine with perk icons and descriptions, and a notification when it changes.'],
  ['2v8 and squads', 'A shared 2v8 duo streak, and a separate streak for each squad you play with.'],
  ['Streaks tab', 'Every character’s current and best streak in one list. Bring in your old streaks.'],
  ['Log backups', 'Dated backups of your logs in Documents › Uro Backups, once a day, each with an Excel spreadsheet.'],
  ['Hotkeys', 'Log trials without leaving the game.'],
  ['Channel alerts', 'Notifications when UroWesk uploads or goes live on Twitch.'],
  ['Private', 'Your data stays in one file on your computer. No account. One anonymous daily ping (random ID, version, OS) for the player count, which you can turn off.'],
  ['Auto-updates', 'Installed copies update themselves; everyone else gets a heads-up with a download link.']
];
export const FAQ = [
  ['Is Uro free?', 'Yes. It’s a free fan project from the UroWesk channel.'],
  ['Can I use it without installing anything?', 'Yes, Uro also runs in your browser at urowesk.com/uro/web. It’s the same tracker. The app adds hotkeys while you play, the OBS overlay, Steam sync and Spotify, and has no ads.'],
  ['Does it touch the game or my DBD account?', 'No. You log trials yourself (one click or a hotkey), adepts come from your public Steam achievements, and codes and queue times come from DBD Coupons and Dead by Queue.'],
  ['Does it work for console players?', 'Uro runs on your computer, so you can log console games by hand. Steam adept sync and the in-game hotkeys are for PC.'],
  ['Is there a Mac version?', 'No. Uro is for Windows and Linux. On Linux, DBD runs through Steam with Proton and Uro sits alongside it.'],
  ['How do updates work?', 'Uro checks for a new version when it starts and every few hours. The Windows installer and the Linux AppImage download it in the background and install it when you restart Uro. The portable .exe and the .deb show a message with a download link.'],
  ['What does Uro send?', 'Once a day: a random install ID, the Uro version and your OS, so the site can show how many people play. No name, Steam info or matches. Turn it off in Settings › Player count.'],
  ['Why is Uro so much smaller now?', 'Since 0.12 Uro is built with Rust and uses the web view your computer already has, instead of carrying a whole browser. A much smaller download, far less memory, same app.'],
  ['Can it start with my computer?', 'Yes, in the tray, so your hotkeys, alerts and OBS overlay are ready when you open DBD. It’s a checkbox in the installer and in Settings › This computer.'],
  ['Why does my computer warn me?', 'Uro isn’t code-signed yet, so Windows SmartScreen warns the first time. The First launch steps get you past it.']
];
const LOG = [
  ['0.19', ['A subscribe / follow animation for OBS: for YouTube, Twitch or both, with your own words, colours and timing. In between, nothing is drawn.']],
  ['0.18', ['Stats in Streaks: win rate, kills per trial, your best and worst characters, the last 30 days next to all time.', 'Challenges in Streaks: All Killers, or your own with the characters, win rule and goal you want. Your normal logs count.', 'Three more OBS overlays: today’s score, your challenge, and your Randomizer build. Each has its own link.', 'Share your streak as a picture: copy it or save it.', 'The Randomizer remembers your last build.']],
  ['0.17', ['Much lighter on your computer: the moving background costs far less to draw, and it stops completely while you’re in the game.', 'A switch in Theme to keep the background still.', 'Logging a trial is quicker, most of all with thousands of logs.', 'The OBS overlay gets only what it shows.']],
  ['0.16', ['The Spotify bar at the bottom is slimmer, and you can pick it in full screen too: the button at the top right of the panel moves it.', 'Lyrics can be made bigger or smaller with A− and A+, and their resize handle is easier to see.']],
  ['0.15', ['The Spotify panel can be resized: drag its edge. In a smaller window it’s now a bar at the bottom, so you don’t need full screen.', 'Lyrics that follow the song; click a line to jump there. They have their own switch, because Uro asks lrclib.net for them.', 'A volume slider for Spotify only, and a search box that opens in Spotify.', 'Song covers no longer show Spotify’s logo underneath.']],
  ['0.14', ['Spotify on the Log page: see what’s playing and skip, pause, shuffle or repeat without leaving Uro. It talks to the Spotify app on your computer, no Spotify login and nothing sent anywhere. Turn it on when Uro asks, or in Settings.', 'The update bar no longer disappears if an update can’t install by itself; it offers the download instead.']],
  ['0.13', ['Hide the For you tips you don’t want; hidden ones fold into one small line where you can bring them back.', 'A custom theme now works with The Mastermind too, instead of always switching to Uroboros mode.', 'The hand and text cursors match your theme, like the arrow.', 'The Streaks tab remembers how you sorted it.', 'Queue times refresh every 2 minutes, following Dead by Queue.', 'The OBS overlay link is blurred until you click Show, so it stays private on stream.', 'Picking a theme no longer changes the killer or survivor on the Log.']],
  ['0.12', ['Rebuilt in Rust: a much smaller download and far less memory.', 'Starts with your computer, in the tray (a checkbox in the installer).', 'Closing the window keeps Uro in the tray, so hotkeys and the overlay keep working.', 'Your logs, name, main and settings move over by themselves.', 'New downloads: a portable .exe for Windows and a .deb for Ubuntu.']],
  ['0.11', ['A streak for every killer and survivor, and a Streaks tab with all of them.', 'Bring in the streaks you already have.', 'A separate streak for every squad you play with.', 'Custom themes: colours, background, font, cursor.', 'Backups come with an Excel spreadsheet.', 'Your 2v8 partner’s killer behind the ring.', 'Randomizer: the power locks with the killer, and every killer shows their own power icon.']],
  ['0.10', ['2v8 with the real 16-killer roster, two killers on the overlay.', 'Randomizer: choose any slot, randomize the rest.', 'Settings tab with UroWesk upload and live notifications.', 'Bigger streak ring, foldable cards.']],
  ['0.9', ['2v8 duo and squad escape streaks, with their own overlays.', 'Random build generator.', 'Shrine of Secrets tab with notifications.', 'Character picker with portraits, numpad hotkeys, a cursor themed after your main.', 'Dated log backups and a “Delete logs” button.', 'Uro greets you by name.']]
];

function Primary() {
  const { os, platforms, href, version } = useSite();
  const p = os && platforms[os];
  if (p) return (
    <div className="primary">
      <div className="os"><Icon n={os} /> {p.name} detected</div>
      <div className="row">{p.files.map(f => <a key={f.kind} className={'btn' + (f.main ? ' red' : '')} href={href(f)} download><Icon n="down" />{f.kind} <small>{f.ext}</small></a>)}</div>
      <div className="meta">Uro v{version} · {p.note} · <a href="#all">Other systems</a></div>
    </div>
  );
  const mac = os === 'mac';
  return (
    <div className="primary">
      <div className="os">{mac ? 'No Mac version' : 'Pick your system below'}</div>
      <div className="row"><a className="btn red" href="#all">{mac ? 'Windows and Linux downloads' : 'See all downloads'}</a></div>
      <div className="meta">{mac ? 'Uro is for Windows and Linux. On a Mac you can still try the live demo on the Uro page.' : 'Uro is a desktop app for Windows and Linux.'}</div>
    </div>
  );
}

function Platform({ k }) {
  const { os, platforms, href, file } = useSite();
  const p = platforms[k];
  return (
    <Reveal as="section" className={'card plat' + (os === k ? ' me' : '')}>
      <h3><Icon n={k} />{p.name}</h3>
      <p className="note">{p.note}</p>
      <div className="fl">
        {p.files.map(f => (
          <a key={f.kind} className={'fbtn' + (f.main ? ' main' : '')} href={href(f)} download title={file(f)}>
            <span className="ext">{f.ext}</span><span><b>{f.kind}</b><small>{f.hint}</small></span><Icon n="down" />
          </a>
        ))}
      </div>
      <details className="more"><summary>First launch</summary><ol className="steps">{STEPS[k].map((s, i) => <li key={i}>{s}</li>)}</ol></details>
    </Reveal>
  );
}

function Shots() {
  const [open, setOpen] = useState(null);
  return (
    <>
      <div className="shots">
        {SHOTS.map(([scene, w, t, c]) => (
          <Reveal as="figure" key={scene} className={w} onClick={() => setOpen(scene)}>
            <AppWindow title={'Uro · ' + t} badge="Sample data" scene={scene} still />
            <figcaption><b>{t}</b><span>{c}</span></figcaption>
          </Reveal>
        ))}
      </div>
      {open && <Lightbox scene={open} close={() => setOpen(null)} />}
    </>
  );
}
function Lightbox({ scene, close }) {
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  return (
    <div className="lightbox" role="dialog" aria-label="Uro live demo" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <button className="x" type="button" aria-label="Close" onClick={close}>×</button>
      <AppWindow badge="Live demo · sample data" scene={scene} eager />
    </div>
  );
}

export default function Download() {
  return (
    <>
      <Reveal as="section" className="card edge split" shown>
        <div>
          <p className="chapter">Download · <Version /></p>
          <h1>Get <em>Uro</em></h1>
          <p className="lead">Free for Windows and Linux. Small, starts with your computer, updates itself.</p>
          <Counts />
        </div>
        <Primary />
      </Reveal>

      <Reveal className="rule" id="all"><h2>All <em>systems</em></h2></Reveal>
      <div className="grid2"><Platform k="win" /><Platform k="linux" /></div>

      <Reveal className="rule" id="screens"><h2>Screen<em>shots</em></h2></Reveal>
      <Reveal as="p" className="muted intro">These are live: the real Uro window running with sample data. Click one to open it full size.</Reveal>
      <Shots />

      <Reveal className="rule"><h2>Briefing</h2></Reveal>
      <div className="grid2">
        <Reveal as="section" className="card"><h3>Features</h3><div className="feats">{FEATS.map(([a, b]) => <div key={a}><b>{a}</b><span>{b}</span></div>)}</div></Reveal>
        <div className="stack">
          <Reveal as="section" className="card faq"><h3>FAQ</h3>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</Reveal>
          {LOG.map(([v, items]) => <Reveal as="section" key={v} className="card"><h3>New in {v}</h3><ul className="log">{items.map(x => <li key={x}>{x}</li>)}</ul></Reveal>)}
        </div>
      </div>
    </>
  );
}
