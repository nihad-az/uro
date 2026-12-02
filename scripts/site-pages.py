import re,os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))  # run: python3 scripts/site-pages.py
src=open('src/renderer/index.html').read()
mark=re.search(r'<button class="wordmark".*?</button>',src,re.S).group(0)
AV='https://yt3.googleusercontent.com/KLM2g1Zcj-b9n5gR-j42Gv85gdBva4cQy28zxYibeXkphAsU3xY27lC-1tNyjKi_f9lleKlQ=s160-c-k-c0x00ffffff-no-rj'
AVBIG='https://yt3.googleusercontent.com/KLM2g1Zcj-b9n5gR-j42Gv85gdBva4cQy28zxYibeXkphAsU3xY27lC-1tNyjKi_f9lleKlQ=s400-c-k-c0x00ffffff-no-rj'
BAN='https://yt3.googleusercontent.com/Y42S8u57AzE_fy1oPbIrctcpgedM4-I7e3qScE7P6xmAMLHz03QEIP6uAQN_cyp4y9rS0yaYRQ=w2120-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj'
YT='https://www.youtube.com/@UroWesk'
TW='https://www.twitch.tv/urowesk'
DC='https://discord.com/invite/qXVwZrDerB'
UPLOADS='UUFxm4NM7xel_O6JwOfPvKAg'
I={
'flame':'<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6.5 0 2 1 3.5 2.5 3.5C11.5 8 10 5.5 12 2z" fill="currentColor"/></svg>',
'dice':'<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" fill="currentColor"/><g fill="#0a0708"><circle cx="8" cy="8" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="8" cy="16" r="1.7"/><circle cx="16" cy="16" r="1.7"/></g></svg>',
'shrine':'<svg viewBox="0 0 24 24"><path d="M12 2 21 12 12 22 3 12z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7 17 12 12 17 7 12z" fill="currentColor"/></svg>',
'vial':'<svg viewBox="0 0 24 24"><path d="M9 2h6M10 2v6L5 18a2.5 2.5 0 0 0 2.2 4h9.6a2.5 2.5 0 0 0 2.2-4l-5-10V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 15h9l1.5 3.5H6z" fill="currentColor"/></svg>',
'home':'<svg viewBox="0 0 24 24"><path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z" fill="currentColor"/></svg>',
'play':'<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3" fill="currentColor"/><path d="m10 9 5 3-5 3z" fill="#0a0708"/></svg>',
'shades':'<svg viewBox="0 0 24 24"><path d="M1 8h22M2.5 8h8l-.6 3.4c-.3 1.6-1.4 2.6-3 2.6H6c-1.6 0-2.7-1-3-2.6zM13.5 8h8L21 11.4c-.3 1.6-1.4 2.6-3 2.6h-1c-1.6 0-2.7-1-3-2.6z" fill="currentColor" stroke="currentColor" stroke-width="1.4"/></svg>',
'down':'<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 5-5m-5 5-5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
'eye':'<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8.5c1 2 1 5 0 7-1-2-1-5 0-7z" fill="currentColor"/></svg>',
'ring':'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="40 14"/></svg>',
'skull':'<svg viewBox="0 0 24 24"><path d="M12 3c-4.4 0-7.5 3-7.5 7 0 2.3 1 3.8 2.5 4.8V18h2v2h1.5v-2h3v2H15v-2h2v-3.2c1.5-1 2.5-2.5 2.5-4.8 0-4-3.1-7-7.5-7z" fill="currentColor"/><circle cx="9" cy="11" r="1.8" fill="#0a0708"/><circle cx="15" cy="11" r="1.8" fill="#0a0708"/></svg>',
'case':'<svg viewBox="0 0 24 24"><path d="M9 5h6v2H9z" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="7" width="18" height="13" rx="1.5" fill="currentColor"/><path d="M12 10.5v6M9 13.5h6" stroke="#111" stroke-width="2.2"/></svg>',
'glass':'<svg viewBox="0 0 24 24"><path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
'mask':'<svg viewBox="0 0 24 24"><path d="M4 4c5 1.6 11 1.6 16 0v7c0 6-4 10-8 11-4-1-8-5-8-11z" fill="currentColor"/><path d="M7 10.5c1.2-.9 2.8-.9 4 0M13 10.5c1.2-.9 2.8-.9 4 0M9 16c2 1.2 4 1.2 6 0" fill="none" stroke="#0a0708" stroke-width="1.8" stroke-linecap="round"/></svg>',
'key':'<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10h2M10 10h2M14 10h2M7 14h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
'cam':'<svg viewBox="0 0 24 24"><path d="M4 7h3l2-2.5h6L17 7h3v12H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
'twitch':'<svg viewBox="0 0 24 24"><path d="M4 2 2.5 6v14H7v2.5h2.5L12 20h3.5L21 14.5V2zm15 11.5L16 16.5h-4l-2.5 2.5V16.5H6V4h13z" fill="currentColor"/><path d="M11 7.5h2v5h-2zM15.5 7.5h2v5h-2z" fill="currentColor"/></svg>',
'discord':'<svg viewBox="0 0 24 24"><path d="M19.5 5.5A16 16 0 0 0 15.6 4l-.5 1a15 15 0 0 0-6.2 0l-.5-1a16 16 0 0 0-3.9 1.5C2 9.3 1.4 13 1.7 16.6A16 16 0 0 0 6.5 19l1-1.6a10 10 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 11.4 0l.4.3c-.5.3-1 .6-1.6.8l1 1.6a16 16 0 0 0 4.8-2.4c.4-4.2-.6-7.9-2.8-11.1zM8.7 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z" fill="currentColor"/></svg>',
'monitor':'<svg viewBox="0 0 24 24"><rect x="2.5" y="4" width="19" height="13" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 21h8M12 17v4" stroke="currentColor" stroke-width="2"/></svg>'
}
def page(title,desc,cur,pre,body):
    nav=lambda key,href,icon,label,ext='': f'<a href="{href}"{" aria-current=\"page\"" if cur==key else ""}{" target=\"_blank\" rel=\"noopener\"" if ext else ""}>{I[icon]}<span>{label}</span>{"<span class=\"ext\">↗</span>" if ext else ""}</a>'
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:image" content="{BAN}">
<meta name="theme-color" content="#111214">
<link rel="icon" href="{pre}img/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Special+Elite&family=Saira+Stencil+One&family=Roboto:wght@400;700&family=Roboto+Condensed:wght@700&display=swap">
<link rel="stylesheet" href="{pre}css/site.css">
</head>
<body>
<canvas id="bg" aria-hidden="true"></canvas>
<div class="shell">
<aside class="side">
  <a class="brand" href="{pre}index.html"><img src="{AV}" alt="" width="48" height="48"><span><b>UROWESK</b><small>urowesk.com</small></span></a>
  <p class="group">Channel</p>
  <nav class="menu" aria-label="Channel">
    {nav('home',pre+'index.html','home','Home')}
    {nav('videos',pre+'index.html#videos','play','Videos')}
    {nav('yt',YT,'play','YouTube',1)}
    {nav('tw',TW,'twitch','Twitch',1)}
    {nav('dc',DC,'discord','Discord',1)}
  </nav>
  <p class="group">Uro app</p>
  <nav class="menu" aria-label="Uro">
    {nav('uro',pre+'uro/index.html','shades','Uro')}
    {nav('demo',pre+'uro/index.html#demo','monitor','Live demo')}
    {nav('dl',pre+'uro/download.html','down','Download')}
  </nav>
  <figure class="quote"><blockquote id="quip">Seven minutes. Seven minutes is all I can spare to play with you.</blockquote><figcaption>Albert Wesker</figcaption></figure>
</aside>
<main>
{body}
<footer>
  <p>© UroWesk · <a href="{YT}" target="_blank" rel="noopener">YouTube</a> · <a href="{TW}" target="_blank" rel="noopener">Twitch</a> · <a href="{DC}" target="_blank" rel="noopener">Discord</a></p>
  <p>Uro gets codes from <a href="https://www.dbdcoupons.com/" target="_blank" rel="noopener">DBD Coupons</a>, queue times from <a href="https://www.deadbyqueue.com/" target="_blank" rel="noopener">Dead by Queue</a>, perks, items and the Shrine from <a href="https://dbd.tricky.lol/" target="_blank" rel="noopener">dbd.tricky.lol</a>, and portraits and icons from the <a href="https://deadbydaylight.wiki.gg/" target="_blank" rel="noopener">Dead by Daylight Wiki</a>.</p>
  <p>Fan project. Not affiliated with or endorsed by Behaviour Interactive or Capcom. Dead by Daylight, Resident Evil, Albert Wesker and their characters belong to their respective owners; game art is used under Behaviour's fan-content guidelines.</p>
</footer>
</main>
</div>
<script src="{pre}uro/app/shared/roster.js"></script>
<script src="{pre}uro/app/shared/themes.js"></script>
<script src="{pre}uro/app/shared/logic.js"></script>
<script>window.uroAmbient = .6; // calm Uroboros tentacles behind the whole site</script>
<script src="{pre}uro/app/renderer/bg.js"></script>
<script src="{pre}js/release.js"></script>
<script src="{pre}js/site.js"></script>
</body>
</html>
'''
# ---------- urowesk.com home ----------
home=f'''
<section class="card hero edge reveal in">
  <img class="banner" src="{BAN}" alt="UroWesk: Subscribe for more Uroboros">
  <div class="who">
    <img src="{AVBIG}" alt="UroWesk">
    <div class="t"><p class="chapter">Dead by Daylight · Wesker main · YouTube &amp; Twitch</p><h1 style="font-size:clamp(40px,4.8vw,70px)">Uro<em>Wesk</em></h1></div>
    <div class="row"><a class="btn red" href="{YT}?sub_confirmation=1" target="_blank" rel="noopener">{I['play']}Subscribe</a><a class="btn twitch" href="{TW}" target="_blank" rel="noopener">{I['twitch']}Follow on Twitch</a><a class="btn" href="uro/index.html">{I['shades']}Get Uro</a></div>
  </div>
</section>

<div class="grid2" style="margin-top:16px">
  <section class="card reveal" id="videos">
    <h3>Latest uploads <a class="cnt" href="{YT}/videos" target="_blank" rel="noopener" style="text-decoration:none">All videos ↗</a></h3>
    <div class="video"><iframe src="https://www.youtube-nocookie.com/embed/videoseries?list={UPLOADS}" title="UroWesk latest uploads" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>
  </section>
  <section class="card reveal" id="twitch">
    <h3>Live on Twitch <a class="cnt" href="{TW}" target="_blank" rel="noopener" style="text-decoration:none">twitch.tv/urowesk ↗</a></h3>
    <div class="video"><iframe data-twitch="urowesk" title="UroWesk on Twitch" loading="lazy" allowfullscreen></iframe></div>
    <div class="row" style="margin-top:14px"><a class="btn twitch" href="{TW}" target="_blank" rel="noopener">{I['twitch']}Follow</a><a class="btn" href="{DC}" target="_blank" rel="noopener">{I['discord']}Join the Discord</a></div>
  </section>
</div>

<div class="rule reveal"><h2>Uro <em>tracker</em></h2></div>
<section class="card edge reveal split" id="uro">
  <div>
    {mark.replace('id="mark"','id="mark"').replace('aria-label="Uro"','aria-label="Uro: click the sunglasses"')}
    <p class="lead">The Dead by Daylight tracker from the channel. Win streaks, adepts, codes, queue times and an OBS overlay, in a Resident Evil 5 style menu.</p>
    <div class="row" style="margin-top:22px"><a class="btn red" data-dl href="uro/download.html">Download</a><a class="btn" href="uro/index.html">{I['eye']}See features</a></div>
    <p class="hint">Free · Windows and Linux · <span data-version>v0.12.0</span></p>
    <div class="counts" data-stats hidden><span data-stat-wrap hidden><b data-stat="downloads">0</b><small>downloads</small></span><span data-stat-wrap hidden><b data-stat="active30">0</b><small>players this month</small></span><span data-stat-wrap hidden><b data-stat="players">0</b><small>players all time</small></span></div>
  </div>
  <div class="window"><div class="bar"><i></i><i></i><i></i><span>Uro</span><b>Live · sample data</b></div><div class="screen static" data-scene="log"></div></div>
</section>
'''
# ---------- Uro overview ----------
def slot(n,ic,t,p,cls=''): return f'<div class="slot {cls}"><span class="num">{n:02d}</span><div class="ic">{I[ic]}</div><b>{t}</b><span>{p}</span></div>'
inv=''.join([
 f'<div class="slot big"><span class="num">01</span><div class="ic">{I["ring"]}</div><b>Liquid streak ring</b><span>Log a trial in one click or a hotkey. A win pours in, a loss drains it, every five wins it dodges like Wesker.</span><div class="viz"><svg class="gauge" id="fGauge" viewBox="0 0 220 220" aria-hidden="true"></svg></div></div>',
 slot(2,'skull','Adepts, synced','Link your public Steam profile; every adept you own is ticked off, then checked every 30 minutes.'),
 slot(3,'case','Codes','Every active code from DBD Coupons as a supply case. Copy it, mark it used, get pinged for new ones.'),
 slot(4,'glass','Queue times','Killer and survivor queues and bloodpoint bonuses for every region, from Dead by Queue.'),
 slot(5,'eye','OBS overlay','A live streak card for your stream. Paste one link into OBS.'),
 slot(6,'mask','Your main','Pick your killer or survivor main; Uro wears their colours and suggests goals for your role.'),
 slot(7,'key','Hotkeys','Ctrl+Alt+0–4 for kills, E or D for escapes and deaths, without leaving the game.'),
 slot(8,'eye','Channel alerts','A notification when UroWesk uploads or goes live on Twitch, plus new codes and shrine changes.'),
 slot(9,'shades','Uroboros','Select The Mastermind. The whole app turns aggressive as your streak climbs.'),
 slot(10,'dice','Randomizer','Random killer or survivor builds. Lock the killer (their power comes with them), an item or any perks, and randomize the rest.'),
 slot(11,'shrine','Shrine of Secrets',"This week's shrine perks with icons and descriptions, and a ping when it changes."),
 slot(12,'ring','2v8 and squads','A 2v8 duo streak with your partner, and a streak for every squad you play with. Both work on the overlay.'),
 slot(13,'flame','A streak per character','Every killer and survivor keeps their own streak, all on the Streaks tab. Bring in the streaks you already have and Uro carries on.'),
 slot(14,'mask','Custom themes','Your own colours, background, font and cursor.','w2'),
 slot(15,'vial','Excel backups','Daily backups of your logs, with a spreadsheet of every character and trial.','w2'),
])
uro=f'''
<section class="card edge reveal in split" id="demo">
  <div>
    <p class="chapter">Chapter 1 · The tracker</p>
    {mark.replace('aria-label="Uro"','aria-label="Uro: click the sunglasses"')}
    <h1 style="margin-top:14px;font-size:clamp(40px,4.6vw,66px)">Every streak.<br>Every adept.<br><em>One app.</em></h1>
    <p class="lead">Uro tracks your win streaks, adepts, codes and queue times, and puts your streak on stream. Free, runs on your computer, no account.</p>
    <div class="row" style="margin-top:22px"><a class="btn red" data-dl href="download.html">Download</a><a class="btn" href="download.html#all">All systems</a></div>
    <p class="hint">Windows · Linux · <span data-version>v0.12.0</span></p>
    <div class="counts" data-stats hidden><span data-stat-wrap hidden><b data-stat="downloads">0</b><small>downloads</small></span><span data-stat-wrap hidden><b data-stat="active30">0</b><small>players this month</small></span><span data-stat-wrap hidden><b data-stat="players">0</b><small>players all time</small></span></div>
  </div>
  <div>
    <div class="window"><div class="bar"><i></i><i></i><i></i><span>Uro</span><b>Live demo · click around</b></div><div class="screen" data-scene="log"></div></div>
    <p class="hint">The real app, running in your browser with sample data. Press 0–4 to log a trial.</p>
  </div>
</section>

<div class="rule reveal"><h2>Inventory</h2></div>
<section class="card reveal"><h3>Features <span class="cnt">15 items</span></h3><div class="inv">{inv}</div></section>

<div class="rule reveal"><h2>On <em>stream</em></h2></div>
<div class="grid2">
  <section class="card reveal"><h3>OBS overlay</h3>
    <p style="margin:0" class="muted">Add one browser source in OBS and your streak card updates the moment you log a trial.</p>
    <ul class="ticks"><li><b>Live:</b> no refresh, no delay.</li><li><b>Your character</b> sits behind the ring.</li><li><b>Themed</b> to your main, or Wesker red by default.</li><li><b>Local:</b> the overlay runs on your computer.</li></ul>
  </section>
  <div class="stage reveal"><span class="live"><i></i>LIVE</span><div class="ovhost" id="ovDemo"></div></div>
</div>

<div class="rule reveal"><h2>Your <em>main</em></h2></div>
<div class="grid2">
  <div class="stage reveal"><span class="live"><i></i>THEME</span><div class="ovhost" id="themeDemo"></div></div>
  <section class="card reveal"><h3>Themes</h3>
    <p style="margin:0" class="muted">Pick your killer or survivor main and Uro wears their colours: buttons, the streak liquid, the background and your overlay. Killer mains get veins, survivor mains get fog and campfire embers. Or make a custom theme with your own colours, background, font and cursor. Pick one:</p>
    <div class="swatches" id="swatches"></div>
  </section>
</div>

<section class="card egg reveal" style="margin-top:56px">
  <blockquote>Seven minutes. Seven minutes is all I can spare to play with you.</blockquote>
  <cite>Albert Wesker</cite>
  <p class="muted" style="margin-top:16px">Select The Mastermind in Uro and see what happens. Or click the sunglasses seven times.</p>
  <div class="row" style="justify-content:center;margin-top:20px"><a class="btn red" data-dl href="download.html">Download</a></div>
</section>
'''
# ---------- download ----------
def plat(key,name,steps): return f'<section class="card plat reveal" data-os="{key}"><h3>{name}</h3><p class="note"></p><div class="fl"></div><details class="more"><summary>First launch</summary><ol class="steps">{steps}</ol></details></section>'
plats=''.join([
 plat('win','Windows','<li>Run the installer. If SmartScreen says it protected your PC, click <b>More info</b>, then <b>Run anyway</b> (Uro isn\'t code-signed yet).</li><li>On the last page, leave <b>Start Uro when Windows starts</b> ticked to have it ready in the tray, hotkeys and all.</li><li>Or run the portable <code>.exe</code> from anywhere, nothing to install.</li><li>Already have an older Uro? The installer moves you over: your logs and settings stay.</li>'),
 plat('linux','Linux','<li>Make the AppImage executable: <code>chmod +x Uro_*.AppImage</code>, then run it.</li><li>On Ubuntu or Debian you can install the <code>.deb</code> instead: <code>sudo apt install ./Uro_*.deb</code>.</li><li>Uro starts with your computer, in the tray. Turn it off in Settings › This computer.</li><li>Some distros need <code>libfuse2</code> for AppImages.</li>')])
shots=[('log','wide','Log','One-click logging, the liquid streak ring, today and your last trials.'),
 ('streaks','','Streaks','Every killer\'s current and best streak, including the ones you brought in.'),
 ('squads','','Squads','A streak for each group of teammates.'),
 ('duo','','2v8','The duo streak with your partner\'s killer.'),
 ('custom','','Custom theme','Your own colours. Your main stays in the menu.'),
 ('codes','','Codes','Active codes as supply cases. Open one to copy it.'),
 ('queues','','Queue times','Every region, both roles, bonuses and events.'),
 ('adepts','','Adepts','All killers and survivors. Steam ticks off yours.'),
 ('overlay','','OBS overlay','Preview and copy the overlay link.'),
 ('survivor','','Survivor main','Themed after Nea, with survivor goals.'),
 ('uro','','Uroboros','Select The Mastermind. Things escalate.')]
gal=''.join(f'<figure class="{w} reveal"><div class="window"><div class="bar"><i></i><i></i><i></i><span>Uro · {t}</span><b>Sample data</b></div><div class="screen static" data-scene="{s}"></div></div><figcaption><b>{t}</b><span>{c}</span></figcaption></figure>' for s,w,t,c in shots)
fl=[('Win streaks','A streak for every killer and survivor, best ever, today, your own win rule. Bring in the streaks you already have.'),('Adepts','All 45 killers and 55 survivors. Sync from Steam or tick them yourself.'),('Codes','Every active code from DBD Coupons, with alerts for new ones.'),('Queue times','Live queues and bloodpoint bonuses per region from Dead by Queue.'),('OBS overlay','A live streak card with your character behind the ring.'),('Themes','Your main\'s colours everywhere, even the cursor, or a custom theme of your own, plus goals for your role.'),('Randomizer','Random killer or survivor builds with icons. Lock the killer (and their power), any perk or item, and randomize the rest.'),('Shrine of Secrets','The current shrine with perk icons and descriptions, and a notification when it changes.'),('2v8 and squads','A shared 2v8 duo streak, and a separate streak for each squad you play with.'),('Streaks tab','Every character\'s current and best streak in one list. Bring in your old streaks.'),('Log backups','Dated backups of your logs in Documents › Uro Backups, once a day, each with an Excel spreadsheet.'),('Hotkeys','Log trials without leaving the game.'),('Channel alerts','Notifications when UroWesk uploads or goes live on Twitch.'),('Private','Your data stays in one file on your computer. No account. One anonymous daily ping (random ID, version, OS) for the player count, which you can turn off.'),('Auto-updates','Installed copies update themselves; everyone else gets a heads-up with a download link.')]
feats=''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a,b in fl)
faq=[('Is Uro free?','Yes. It\'s a free fan project from the UroWesk channel.'),
 ('Does it touch the game or my DBD account?','No. You log trials yourself (one click or a hotkey), adepts come from your public Steam achievements, and codes and queue times come from DBD Coupons and Dead by Queue.'),
 ('Does it work for console players?','Uro runs on your computer, so you can log console games by hand. Steam adept sync and the in-game hotkeys are for PC.'),
 ('Is there a Mac version?','No. Uro is for Windows and Linux. On Linux, DBD runs through Steam with Proton and Uro sits alongside it.'),
 ('How do updates work?','Uro checks for a new version when it starts and every few hours. The Windows installer and the Linux AppImage download it in the background and install it when you restart Uro. The portable .exe and the .deb show a message with a download link.'),
 ('What does Uro send?','Once a day: a random install ID, the Uro version and your OS, so the site can show how many people play. No name, Steam info or matches. Turn it off in Settings › Player count.'),
 ('Why is Uro so much smaller now?','Since 0.12 Uro is built with Rust and uses the web view your computer already has, instead of carrying a whole browser. A much smaller download, far less memory, same app.'),
 ('Can it start with my computer?','Yes, in the tray, so your hotkeys, alerts and OBS overlay are ready when you open DBD. It\'s a checkbox in the installer and in Settings › This computer.'),
 ('Why does my computer warn me?','Uro isn\'t code-signed yet, so Windows SmartScreen warns the first time. The First launch steps get you past it.')]
faqs=''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q,a in faq)
dl=f'''
<section class="card edge reveal in split">
  <div><p class="chapter">Download · <span data-version>v0.12.0</span></p><h1>Get <em>Uro</em></h1><p class="lead">Free for Windows and Linux. Small, starts with your computer, updates itself.</p><div class="counts" data-stats hidden><span data-stat-wrap hidden><b data-stat="downloads">0</b><small>downloads</small></span><span data-stat-wrap hidden><b data-stat="active30">0</b><small>players this month</small></span><span data-stat-wrap hidden><b data-stat="players">0</b><small>players all time</small></span></div></div>
  <div class="primary" id="primary"><div class="os" id="pOS"></div><div class="row" id="pRow"></div><div class="meta" id="pMeta"></div></div>
</section>
<div class="rule reveal" id="all"><h2>All <em>systems</em></h2></div>
<div class="grid2">{plats}</div>
<div class="rule reveal" id="screens"><h2>Screen<em>shots</em></h2></div>
<p class="muted reveal" style="margin:-6px 0 16px">These are live: the real Uro window running with sample data. Click one to open it full size.</p>
<div class="shots">{gal}</div>
<div class="rule reveal"><h2>Briefing</h2></div>
<div class="grid2">
  <section class="card reveal"><h3>Features</h3><div class="feats">{feats}</div></section>
  <div class="stack">
    <section class="card reveal faq"><h3>FAQ</h3>{faqs}</section>
    <section class="card reveal"><h3>New in 0.12</h3><ul class="log"><li>Rebuilt in Rust: a much smaller download and far less memory.</li><li>Starts with your computer, in the tray (a checkbox in the installer).</li><li>Closing the window keeps Uro in the tray, so hotkeys and the overlay keep working.</li><li>Your logs, name, main and settings move over by themselves.</li><li>New downloads: a portable .exe for Windows and a .deb for Ubuntu.</li></ul></section>
    <section class="card reveal"><h3>New in 0.11</h3><ul class="log"><li>A streak for every killer and survivor, and a Streaks tab with all of them.</li><li>Bring in the streaks you already have.</li><li>A separate streak for every squad you play with.</li><li>Custom themes: colours, background, font, cursor.</li><li>Backups come with an Excel spreadsheet.</li><li>Your 2v8 partner\'s killer behind the ring.</li><li>Randomizer: the power locks with the killer, and every killer shows their own power icon.</li></ul></section>
    <section class="card reveal"><h3>New in 0.10</h3><ul class="log"><li>2v8 with the real 16-killer roster, two killers on the overlay.</li><li>Randomizer: choose any slot, randomize the rest.</li><li>Settings tab with UroWesk upload and live notifications.</li><li>Bigger streak ring, foldable cards.</li></ul></section>
    <section class="card reveal"><h3>New in 0.9</h3><ul class="log"><li>2v8 duo and squad escape streaks, with their own overlays.</li><li>Random build generator.</li><li>Shrine of Secrets tab with notifications.</li><li>Character picker with portraits, numpad hotkeys, a cursor themed after your main.</li><li>Dated log backups and a "Delete logs" button.</li><li>Uro greets you by name.</li></ul></section>
  </div>
</div>
'''
os.makedirs('site/uro',exist_ok=True)
open('site/index.html','w').write(page('UroWesk · Dead by Daylight, Wesker and Uroboros','UroWesk: Dead by Daylight videos with The Mastermind, and Uro, the free streak tracker from the channel.','home','',home))
open('site/uro/index.html','w').write(page('Uro · Dead by Daylight streak tracker · UroWesk','Uro: free Dead by Daylight tracker for win streaks, adepts, codes, queue times and an OBS overlay. Windows and Linux.','uro','../',uro))
open('site/uro/download.html','w').write(page('Download Uro · Windows, Linux · UroWesk','Download Uro for Windows (installer or portable .exe) and Linux (.AppImage or .deb).','dl','../',dl))
print('ok')
