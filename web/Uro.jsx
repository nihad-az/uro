/* /uro/: what the tracker does, the live demo, the overlay and themes. */
import { useState } from 'react';
import { AppWindow, Counts, DlButton, Gauge, Icon, OverlayDemo, Reveal, Version, Wordmark } from './ui.jsx';

const SLOTS = [
  ['skull', 'Adepts, synced', 'Link your public Steam profile; every adept you own is ticked off, then checked every 30 minutes.'],
  ['case', 'Codes', 'Every active code from DBD Coupons as a supply case. Copy it, mark it used, get pinged for new ones.'],
  ['glass', 'Queue times', 'Killer and survivor queues and bloodpoint bonuses for every region, from Dead by Queue.'],
  ['eye', 'OBS overlay', 'Live cards for your stream: your streak, today’s score, your challenge, your random build, or a subscribe animation.'],
  ['mask', 'Your main', 'Pick your killer or survivor main; Uro wears their colours and suggests goals for your role.'],
  ['key', 'Hotkeys', 'Ctrl+Alt+0–4 for kills, E or D for escapes and deaths, without leaving the game.'],
  ['eye', 'Channel alerts', 'A notification when UroWesk uploads or goes live on Twitch, plus new codes and shrine changes.'],
  ['shades', 'Uroboros', 'Select The Mastermind. The whole app turns aggressive as your streak climbs.'],
  ['dice', 'Randomizer', 'Random killer or survivor builds. Lock the killer (their power comes with them), an item or any perks, and randomize the rest.'],
  ['shrine', 'Shrine of Secrets', 'This week’s shrine perks with icons and descriptions, and a ping when it changes.'],
  ['ring', '2v8 and squads', 'A 2v8 duo streak with your partner, and a streak for every squad you play with. Both work on the overlay.'],
  ['flame', 'A streak per character', 'Every killer and survivor keeps their own streak, all on the Streaks tab. Bring in the streaks you already have and Uro carries on.'],
  ['glass', 'Stats', 'Win rate and kills per trial for every character, the last 30 days next to all time.'],
  ['skull', 'Challenges', 'Win with every killer, or make your own rules. The trials you log anyway count.'],
  ['mask', 'Custom themes', 'Your own colours, background, font and cursor.'],
  ['vial', 'Excel backups', 'Daily backups of your logs, with a spreadsheet of every character and trial.']
];
const n2 = n => String(n).padStart(2, '0');

function Slot({ n, icon, title, text, cls = '', children }) {
  return <div className={'slot ' + cls}><span className="num">{n2(n)}</span><div className="ic"><Icon n={icon} /></div><b>{title}</b><span>{text}</span>{children}</div>;
}

const PICKS = ['k3', 'k12', 'k22', 'k20', 'k6', 'k14', 's4', 's25', 's8', 's39', 's53', 's31'];
function Themes() {
  const [main, setMain] = useState('k3');
  const T = globalThis.UroThemes, R = globalThis.UroRoster;
  return (
    <div className="grid2">
      <Reveal className="stage"><span className="live"><i />THEME</span><OverlayDemo id="themeDemo" main={main} /></Reveal>
      <Reveal as="section" className="card">
        <h3>Themes</h3>
        <p style={{ margin: 0 }} className="muted">Pick your killer or survivor main and Uro wears their colours: buttons, the streak liquid, the background and your overlay. Killer mains get veins, survivor mains get fog and campfire embers. Or make a custom theme with your own colours, background, font and cursor. Pick one:</p>
        {T && R && (
          <div className="swatches">
            {PICKS.map(id => { const t = T.theme(id); return (
              <button key={id} type="button" className="sw" aria-pressed={main === id} style={{ '--a': t.a, '--b': t.b }} onClick={() => setMain(id)}><i />{R.cname(id).replace(/^The /, '')}</button>
            ); })}
          </div>
        )}
      </Reveal>
    </div>
  );
}

export default function Uro() {
  return (
    <>
      <Reveal as="section" className="card edge split" id="demo" shown>
        <div>
          <p className="chapter">Free Dead by Daylight win streak tracker</p>
          <Wordmark />
          <h1 style={{ marginTop: 14, fontSize: 'clamp(40px,4.6vw,66px)' }}>Every streak.<br />Every adept.<br /><em>One app.</em></h1>
          <p className="lead">Uro tracks your win streaks, adepts, codes and queue times, and puts your streak on stream. Free, runs on your computer, no account.</p>
          <div className="row" style={{ marginTop: 22 }}><DlButton /><a className="btn" href="web/"><Icon n="monitor" />Use in browser</a><a className="btn" href="download#all">All systems</a></div>
          <p className="hint">Windows · Linux · <Version /></p>
          <Counts />
        </div>
        <div>
          <AppWindow badge="Live demo · click around" scene="log" />
          <p className="hint">The real app, running in your browser with sample data. Press 0–4 to log a trial.</p>
        </div>
      </Reveal>

      <Reveal className="rule"><h2>Inventory</h2></Reveal>
      <Reveal as="section" className="card">
        <h3>Features <span className="cnt">15 items</span></h3>
        <div className="inv">
          <Slot n={1} icon="ring" title="Liquid streak ring" text="Log a trial in one click or a hotkey. A win pours in, a loss drains it, every five wins it dodges like Wesker." cls="big"><div className="viz"><Gauge /></div></Slot>
          {SLOTS.map(([icon, title, text, cls], i) => <Slot key={title} n={i + 2} icon={icon} title={title} text={text} cls={cls} />)}
        </div>
      </Reveal>

      <Reveal className="rule"><h2>On <em>stream</em></h2></Reveal>
      <div className="grid2">
        <Reveal as="section" className="card">
          <h3>OBS overlay</h3>
          <p style={{ margin: 0 }} className="muted">Add one browser source in OBS and your streak card updates the moment you log a trial.</p>
          <ul className="ticks"><li><b>Live:</b> no refresh, no delay.</li><li><b>Your character</b> sits behind the ring.</li><li><b>Themed</b> to your main, or Wesker red by default.</li><li><b>More cards:</b> today’s score, your challenge, your random build, a subscribe / follow animation.</li><li><b>Local:</b> the overlay runs on your computer.</li></ul>
        </Reveal>
        <Reveal className="stage"><span className="live"><i />LIVE</span><OverlayDemo id="ovDemo" /></Reveal>
      </div>

      <Reveal className="rule"><h2>Your <em>main</em></h2></Reveal>
      <Themes />

      <Reveal as="section" className="card egg">
        <blockquote>Seven minutes. Seven minutes is all I can spare to play with you.</blockquote>
        <cite>Albert Wesker</cite>
        <p className="muted" style={{ marginTop: 16 }}>Select The Mastermind in Uro and see what happens. Or click the sunglasses seven times.</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}><DlButton /></div>
      </Reveal>
    </>
  );
}
