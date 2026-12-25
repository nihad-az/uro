/* urowesk.com: the channel, its videos and stream, and the Uro tracker. */
import { AVBIG, DC, TW, UPLOADS, YT, AppWindow, Counts, DlButton, Icon, Reveal, TwitchPlayer, Version, Wordmark, extLink } from './ui.jsx';

export default function Home() {
  return (
    <>
      <Reveal as="section" className="card hero edge" shown>
        <div className="who">
          <img src={AVBIG} alt="UroWesk" width="110" height="110" />
          <h1 className="t">Uro<em>Wesk</em></h1>
          <div className="row">
            <a className="btn red" href={YT + '?sub_confirmation=1'} {...extLink}><Icon n="play" />Subscribe</a>
            <a className="btn twitch" href={TW} {...extLink}><Icon n="twitch" />Follow on Twitch</a>
            <a className="btn" href="uro/"><Icon n="shades" />Get Uro</a>
          </div>
        </div>
      </Reveal>

      <div className="grid2 gap">
        <Reveal as="section" className="card col" id="videos">
          <h3>Latest uploads</h3>
          <div className="video"><iframe src={`https://www.youtube-nocookie.com/embed/videoseries?list=${UPLOADS}`} title="UroWesk latest uploads" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div>
          <div className="row foot">
            <a className="btn red" href={YT + '?sub_confirmation=1'} {...extLink}><Icon n="play" />Subscribe</a>
            <a className="btn" href={YT + '/videos'} {...extLink}>All videos ↗</a>
          </div>
        </Reveal>
        <Reveal as="section" className="card col" id="twitch">
          <h3>Live on Twitch</h3>
          <div className="video"><TwitchPlayer channel="urowesk" /></div>
          <div className="row foot">
            <a className="btn twitch" href={TW} {...extLink}><Icon n="twitch" />Follow</a>
            <a className="btn" href={DC} {...extLink}><Icon n="discord" />Join the Discord</a>
          </div>
        </Reveal>
      </div>

      <Reveal className="rule"><h2>Uro <em>tracker</em></h2></Reveal>
      <Reveal as="section" className="card edge split" id="uro">
        <div>
          <Wordmark />
          <p className="lead">The Dead by Daylight tracker from the channel. Win streaks, adepts, codes, queue times and an OBS overlay, in a Resident Evil 5 style menu.</p>
          <div className="row" style={{ marginTop: 22 }}><DlButton /><a className="btn" href="uro/web/"><Icon n="monitor" />Use in browser</a><a className="btn" href="uro/"><Icon n="eye" />See features</a></div>
          <p className="hint">Free · Windows and Linux · <Version /></p>
          <Counts />
        </div>
        <AppWindow badge="Live · sample data" scene="log" still />
      </Reveal>
    </>
  );
}
