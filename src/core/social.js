/* UroWesk's channels: a notification when a new YouTube video goes up or the Twitch stream goes live.
   - YouTube: the channel's public RSS feed (no key needed), checked every 15 minutes.
   - Twitch: decapi.me, a free public helper that answers "urowesk is offline" or the uptime; checked every 5 minutes.
   The first check only remembers what's there, so nobody gets a pile of old notifications. */
(function (root, name, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require);
  else { const M = root.UroMods = root.UroMods || {}; M[name] = factory(p => { const n = String(p).replace(/^.*\//, '').replace(/\.js$/, ''); return M[n] || root['Uro' + n[0].toUpperCase() + n.slice(1)]; }); }
})(typeof self !== 'undefined' ? self : this, 'social', function (require) {
const YT_CHANNEL = 'UCFxm4NM7xel_O6JwOfPvKAg';
const TWITCH = 'urowesk';
const UA = 'Uro (DBD tracker by UroWesk; +https://urowesk.com)';

function parseFeed(xml) {
  const e = /<entry>([\s\S]*?)<\/entry>/.exec(String(xml || '')); if (!e) return null;
  const get = re => { const m = re.exec(e[1]); return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : ''; };
  const id = get(/<yt:videoId>([^<]+)<\/yt:videoId>/);
  return id ? { id, title: get(/<title>([^<]*)<\/title>/), url: get(/<link rel="alternate" href="([^"]+)"/) || 'https://www.youtube.com/watch?v=' + id, t: Date.parse(get(/<published>([^<]+)<\/published>/)) || 0 } : null;
}
const isLive = txt => !!txt && !/offline|not found|error|invalid/i.test(txt);

class Social {
  /* state: { video, live, seenVideo } persisted by the caller; onChange(state); notify(title, body, url) */
  constructor({ fetchImpl, state, onChange, notify, enabled }) {
    this.fetch = fetchImpl; this.s = { video: null, live: null, seenVideo: null, ...(state || {}) };
    this.onChange = onChange || (() => {}); this.notify = notify || (() => {}); this.enabled = enabled || (() => ({ video: true, live: true }));
    this.timers = [];
  }
  async text(url) { const r = await this.fetch(url, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(String(r.status)); return r.text(); }
  async checkVideo() {
    try {
      const v = parseFeed(await this.text('https://www.youtube.com/feeds/videos.xml?channel_id=' + YT_CHANNEL)); if (!v) return;
      const first = !this.s.seenVideo;
      if (!first && v.id !== this.s.seenVideo && this.enabled().video) this.notify('New UroWesk video', v.title, v.url);
      this.s.video = v; this.s.seenVideo = v.id; this.onChange(this.s);
    } catch (_) { /* offline: next time */ }
  }
  async checkLive() {
    try {
      const up = await this.text('https://decapi.me/twitch/uptime/' + TWITCH);
      if (isLive(up)) {
        if (!this.s.live) {
          let title = ''; try { title = (await this.text('https://decapi.me/twitch/title/' + TWITCH)).slice(0, 140); } catch (_) { /* no title */ }
          if (this.s.live === false && this.enabled().live) this.notify('UroWesk is live on Twitch', title || 'Come hang out.', 'https://www.twitch.tv/' + TWITCH);
          this.s.live = { since: Date.now(), title };
        }
      } else this.s.live = false;
      this.onChange(this.s);
    } catch (_) { /* offline */ }
  }
  start() {
    setTimeout(() => this.checkVideo(), 12000); setTimeout(() => this.checkLive(), 6000);
    this.timers.push(setInterval(() => this.checkVideo(), 15 * 60 * 1000), setInterval(() => this.checkLive(), 5 * 60 * 1000));
    return this;
  }
  stop() { this.timers.forEach(clearInterval); }
}

  return { Social, parseFeed, isLive, YT_CHANNEL, TWITCH };
});
