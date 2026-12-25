/* /guides/dbd-win-streak/: how to count, track and show a win streak. */
import { Ad, DlButton, Icon, useSite } from './ui.jsx';

export const GUIDE_FAQ = [
  ['Does Dead by Daylight show your win streak?', 'You need to keep count yourself or use a tracker. In Uro you log each trial with one click or a hotkey and it counts for you.'],
  ['What counts as a win for killer?', 'Most players use three or four kills. Pick one before you start and keep it for the whole streak. Uro lets you choose.'],
  ['What counts as a win for survivor?', 'Playing alone, your own escape. For a squad, decide how many of the four have to get out.'],
  ['Can I show my streak on stream?', 'Yes. Uro has an OBS overlay: add its link as a browser source and the card changes as you log each trial.']
];
export default function Guide() {
  const { pre } = useSite();
  return (
    <article className="article">
      <header className="phead"><h1>How to track a win streak in Dead by Daylight</h1><p className="lead">Choose your rules, log every trial, and put the number on screen.</p></header>
      <section className="card stack">
        <h2>1. Decide what a win is</h2>
        <p>There’s no single official rule for a streak, so settle yours before the first trial and don’t change it halfway.</p>
        <ul className="ticks"><li><b>Killer, 3+ kills:</b> the common choice. One survivor getting out doesn’t end it.</li><li><b>Killer, 4 kills:</b> the strict version. Any escape is a loss.</li><li><b>Survivor:</b> you escaped, or you didn’t.</li><li><b>Squad:</b> agree on how many of the four must escape.</li><li><b>2v8:</b> count kills out of eight, together with your partner.</li></ul>
        <h2>2. Keep a streak per character</h2>
        <p>Twenty wins on The Nurse and twenty on The Trapper are different things. Tracking each killer and survivor separately tells you who you’re really good with, and one bad trial on a new character doesn’t wipe out the rest.</p>
        <h2>3. Log the trial right away</h2>
        <p>Streaks get lost to “was that 11 or 12?”. Log while the scoreboard is still up. In <a href={pre + 'uro/web/'}>Uro in your browser</a> that’s one click or one key. In the app it’s Ctrl+Alt+0 to 4 for kills, or E and D for escaped and died, without leaving the game.</p>
      </section>
      <Ad slot="read" />
      <section className="card stack gap">
        <h2>4. Show it on stream</h2>
        <ol className="steps"><li>Install Uro and open the Overlay tab.</li><li>Copy the overlay link.</li><li>In OBS, add a Browser source and paste the link.</li><li>Log a trial. The card on your stream changes by itself.</li></ol>
        <h2>5. Keep your old streak</h2>
        <p>Already on a run? In the app, open Streaks and choose “Bring in my streaks”. Enter your current and best streak for each character and Uro counts on from there.</p>
        <div className="row"><DlButton /><a className="btn" href={pre + 'uro/web/'}><Icon n="monitor" />Use in browser</a></div>
      </section>
      <section className="card gap faq"><h2 className="h3">Questions</h2>{GUIDE_FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
    </article>
  );
}
