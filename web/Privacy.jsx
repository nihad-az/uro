/* /privacy/: what the website and the app do with data. Keep this true when something changes. */
import { DC, extLink } from './ui.jsx';
const A = ({ href, children }) => <a href={href} {...extLink}>{children}</a>;
export default function Privacy() {
  return (
    <article className="article">
      <header className="phead"><h1>Privacy</h1><p className="lead">What urowesk.com and the Uro app do with your data. Last changed 25 December 2026.</p></header>
      <section className="card stack">
        <h2>This website</h2>
        <p>There are no accounts. Uro in the browser and the adept checklist save your logs and settings in your own browser. They aren’t sent to us; clearing your browser data deletes them.</p>
        <p>Some parts of the pages come from other companies, which see your IP address and may set cookies: videos from <A href="https://policies.google.com/privacy">YouTube</A>, the stream player from <A href="https://www.twitch.tv/p/legal/privacy-notice/">Twitch</A>, fonts from Google, queue times from Dead by Queue, pictures from the Dead by Daylight Wiki, the live status from DecAPI, and codes, game data, version and download numbers from <A href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">GitHub</A>. The site is hosted by <A href="https://www.cloudflare.com/privacypolicy/">Cloudflare</A>.</p>
        <h2>Advertising</h2>
        <p>Some pages may show ads from Google AdSense. Google and other ad companies use cookies to show ads based on your visits to this and other websites. You can turn off personalised ads in <A href="https://adssettings.google.com/">Google’s Ads Settings</A>, or read <A href="https://policies.google.com/technologies/partner-sites">how Google uses data from sites that use its services</A>. Where the law requires it, you’re asked for your choice first.</p>
        <h2>The Uro app</h2>
        <p>Your logs, name and settings stay in a file on your computer. The app shows no ads. It goes online for codes, queue times, the shrine, game data, pictures, channel alerts and updates. If you link Steam, it asks Steam for your achievements. If you turn on lyrics, it sends the title, artist, album and length of the song to LRCLIB.</p>
        <p>The player count, when it’s in use, is a random ID, the Uro version and your system, once a day. You can turn it off in Settings.</p>
        <h2>Questions</h2>
        <p>Ask on <A href={DC}>Discord</A>.</p>
      </section>
    </article>
  );
}
