# Uro

Dead by Daylight streak, adept and challenge tracker by **UroWesk**, for Windows and Linux.

- **Streaks:** win streaks for killer and survivor, per character, today's record.
- **Adepts:** all 45 killers and 55 survivors, synced automatically from Steam.
- **Global hotkeys:** log a trial without leaving the game.
- **OBS overlay:** a live streak card at `http://127.0.0.1:47821/overlay`.
- **Codes:** every active DBD code, from [DBD Coupons](https://www.dbdcoupons.com/), shown as Wesker-style supply cases: click one to search it and the spray inside carries the code (purple antidote = new code). Copy, mark as used, and get a notification when a new one drops.
- **Queue times:** live killer and survivor queue times and bloodpoint bonuses for every region, plus upcoming events, from [Dead by Queue](https://www.deadbyqueue.com/).
- **Spotify panel (optional):** what the Spotify desktop app is playing, with play/pause, skip, shuffle, repeat, seeking, Spotify's own volume, a search box that opens in Spotify, and lyrics. On the Log page: a column on the right you can resize when the window is wide, or a slim bar at the bottom (always when the window is smaller; in full screen it's your choice). Lyrics can be resized, text included. Uro reads it from the computer's own media controls (Windows' media transport controls and volume mixer; MPRIS over D-Bus with `gdbus` on Linux): no Spotify login and no Spotify web API. Uro asks once whether to show it (only if Spotify is installed); Settings › Spotify turns it on or off. **Lyrics** have their own switch, off by default: while on, Uro sends the song's title, artist, album and length to [LRCLIB](https://lrclib.net/), a free community lyrics database. On Linux the cover picture is loaded from Spotify's own image link, and some Spotify builds ignore shuffle, repeat or volume changes from outside.

Uro never reads game memory, never changes game files and never talks to Behaviour's servers. It reads your public Steam achievements. It isn't affiliated with or endorsed by Behaviour Interactive.

Since 0.12 Uro is a **Rust** app ([Tauri](https://tauri.app)): it uses the web view your computer already has (WebView2 on Windows, WebKitGTK on Linux) instead of shipping a whole browser like Electron did. Same app, a much smaller download and far less memory. It can **start with your computer** in the tray, so hotkeys, alerts and the OBS overlay are ready before you open DBD.

---

## 1. Run it from the source (to work on Uro)

1. Install **Node.js LTS** (https://nodejs.org) and **Rust** (https://rustup.rs).
2. Windows: that's all (WebView2 is built into Windows 10 and 11). Linux (Ubuntu/Debian):
   `sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev build-essential`
3. In the project folder:

```
npm install
npm run dev
```

The first `npm run dev` compiles Rust for a few minutes; after that it starts in seconds.

## 2. Build it yourself (optional)

```
npm run build
```

The installer ends up in `src-tauri/target/release/bundle/` (`nsis/` on Windows; `appimage/` and `deb/` on Linux). Normally you don't need this: GitHub builds every release for you (see "Releasing" below).

> Windows SmartScreen warns about an unsigned installer ("Windows protected your PC"); people click **More info › Run anyway**. A code-signing certificate removes that.

## Website (urowesk.com)

The whole site is in `site/`, styled like the app: a Resident Evil 5 pause menu on the left (Channel: Home, Videos, YouTube, Twitch, Discord · Uro app: Uro, Live demo, Download), tactical panels on the right, the animated veins plus Uroboros tentacles that reach toward your mouse. Type is Special Elite (typewritten, like RE's in-game files) almost everywhere.

- `index.html`: urowesk.com home: your banner and avatar, Subscribe, your latest uploads (a YouTube player that always shows the newest videos from your uploads playlist), your Twitch player (live when you're live), Discord, and the Uro tracker.
- `uro/index.html`: Uro: live demo, features as an RE5 inventory grid, OBS overlay, themes, the Wesker easter egg.
- `uro/download.html`: downloads for Windows and Linux (picks the visitor's system automatically; Mac visitors are told there's no Mac version), live screenshots, features, FAQ, what's new.

Upload everything in `site/` to your host (Netlify, Cloudflare Pages, GitHub Pages, cPanel…).

- **Downloads:** put the six build files in `site/uro/downloads/`, or point `base` in `site/js/release.js` at your GitHub release. That file is the only one to change for a new version.
- **Screenshots are live:** the real app window running with sample data (`site/uro/app/`). After changing the app, run `npm run site`.
- The Twitch player only works on your real domain (Twitch requires it) and shows a link instead when the page is opened from a file.
- The avatar, banner and video player load from YouTube; to host the images yourself, save them into `site/img/` and change the links.

## Updates (Uro updates itself)

**Your data carries over.** Everything (logs, name, main, theme, adepts, streaks, Steam link, settings) is in `uro-data.json` in `%APPDATA%\Uro` (Linux: `~/.config/Uro`), outside the program folder, so updates and reinstalls never touch it. This is the same folder the Electron versions used, so moving to 0.12 keeps everything. The first time a new version starts, it keeps a copy of the file as it was (`uro-data from 0.11.0.json`, newest 3 kept), and daily log backups stay in Documents › Uro Backups.

Every copy of Uro checks for a newer release when it starts and every 6 hours.

- **Windows installer and Linux AppImage:** the update downloads in the background, a bar says "Uro 0.12.1 is ready · Restart to update", and it installs when you click it. Updates are **signed**: Uro only installs files signed with your key.
- **Portable .exe and .deb:** the bar says "Uro 0.12.1 is out · Download" and opens the download page.
- **Electron copies (0.11 and older)** update to 0.12 the usual way: each release also carries the `latest.yml` files their updater reads. The new installer then closes the old Uro, saves a copy of the data to Documents › Uro Backups, uninstalls the old program (the data folder stays) and switches "start with Windows" on, like the ticked box in a fresh install.

### One-time setup: the update signing key

Do this once, before your first Rust release (the build stops without it):

1. Make a key pair on your computer (pick a password and keep it):
   ```
   npx @tauri-apps/cli signer generate -w ~/.tauri/uro.key
   ```
   It prints a **public key** and saves the **private key** in `~/.tauri/uro.key` (on Windows `C:\Users\<you>\.tauri\uro.key`).
2. Paste the public key into `src-tauri/tauri.conf.json` → `plugins.updater.pubkey` (replace `PASTE_YOUR_UPDATER_PUBLIC_KEY_HERE`), commit and push.
3. On GitHub: repo › **Settings › Secrets and variables › Actions › New repository secret**, twice:
   - `TAURI_SIGNING_PRIVATE_KEY`: the whole content of `uro.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: your password

Keep `uro.key` safe and private (a password manager is good). If you lose it, installed copies can't update anymore and people would have to download Uro again.

### Releasing

1. Change `"version"` in `package.json` (e.g. `0.12.1`), commit and push.
2. **Test release first (recommended):** `git tag v0.12.1-test1 && git push origin v0.12.1-test1`. GitHub builds it and publishes a **pre-release**: nobody gets it automatically. Download the installer from the Releases page and try it.
3. **Release for everyone:** `git tag v0.12.1 && git push origin v0.12.1`. Within a few hours every copy of Uro sees it, and the website's download buttons switch to it by themselves.

## Start with the computer

- **Windows:** the installer's last page has **Start Uro when Windows starts (in the tray)**, ticked. It's the `Uro` value in `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`; updates leave it as it is, the uninstaller removes it.
- **Linux:** no installer, so the first start of the AppImage or .deb switches it on (`~/.config/autostart/uro.desktop`) and says so.
- Either way it's in **Settings › This computer**, next to **Closing the window keeps Uro running in the tray**. Right-click the tray icon to quit.

## Keeping the website up to date by itself

- **Download links:** the site asks GitHub for the newest release on every visit and points all buttons and version labels at it, once its files are all built. `site/js/release.js` is only a fallback.
- **The site itself:** the `urowesk` Worker on Cloudflare is connected to this repo (Workers & Pages › urowesk › Settings › Builds): no build command, deploy command `npx wrangler deploy`, settings in `wrangler.jsonc`. `.github/workflows/site.yml` rebuilds `site/` after a change to the app or website code, and Cloudflare puts every push to `main` live.

## Download and player counts on the site

- **Downloads** are counted by GitHub for every release file. The site adds them up (installers, portable .exe, AppImage, .deb; not the update files). With just `repo` set in `site/js/release.js`, this works with no server. Note that auto-updates download the installer too, so the number includes updates.
- **Players** need a tiny server, because only the app knows it's being used. `server/stats-worker` is a Cloudflare Worker (the free plan is plenty). Once a day each copy of Uro sends it a random install ID, its version and the OS, nothing else. Players can turn this off under Settings › Player count.

Deploy the worker (one time, about 5 minutes):

```
npm install -g wrangler
cd server/stats-worker
wrangler login
wrangler d1 create uro-stats          # paste the database_id it prints into wrangler.toml
wrangler d1 execute uro-stats --remote --file=schema.sql
wrangler deploy                       # prints the URL, e.g. https://uro-stats.yourname.workers.dev
```

Then put that URL in `src/core/config.js` (`statsApi`, so the app pings it) and in `site/js/release.js` (`statsApi`, so the site shows "players this month" and "players all time"). Optional: `wrangler secret put GITHUB_TOKEN` (a token with no scopes) raises GitHub's rate limit for the download count. The counts are cached for 10 minutes.

## Builds for Windows and Linux

Uro is for Windows and Linux only (no Mac version). `.github/workflows/release.yml` builds both when you push a tag and attaches the files to the release:

| System | Files |
| --- | --- |
| Windows | `Uro_0.12.0_x64-setup.exe` (installer), `Uro_0.12.0_x64_portable.exe` (no install) |
| Linux | `Uro_0.12.0_amd64.AppImage`, `Uro_0.12.0_amd64.deb` |

plus `.sig` signatures and the update files (`latest.json`, `latest.yml`, `latest-linux.yml`).

## 3. Connect Steam (adepts)

1. In Uro, open **Connections**.
2. Paste your Steam profile link (for example `https://steamcommunity.com/id/yourname`).
3. Click **Sync adepts now**. With "Sync every 30 minutes" on, it keeps itself up to date.

If sync fails, your Steam **Game details** are private. In Steam: **Profile › Edit Profile › Privacy Settings › Game details: Public**.
If you want to keep them private, get your own key at https://steamcommunity.com/dev/apikey and add it under "Sync not working?". The key is stored only on your PC and is never shown to the overlay.

## 4. Hotkeys (work while DBD is focused)

| Keys | What it does |
|---|---|
| Ctrl + Alt + 0 … 4 | Killer trial with that many kills, as your selected killer |
| Ctrl + Alt + E | Survivor escaped, as your selected survivor |
| Ctrl + Alt + D | Survivor died |
| Ctrl + Alt + A | Toggle adept attempt |
| Ctrl + Alt + U | Undo the last trial |

Pick the character in Uro before the trial. Hotkeys use the last character you chose for each role.

## 6. Codes and queue times

- **Codes** tab: all active codes listed on **DBD Coupons** (dbdcoupons.com) as supply cases. Click a case to open it, click **Copy**, then in game open **Store › Redeem Code**. Mark codes as used to keep track. Uro sends a Windows notification for new codes (turn that off under Connections).
- **Queues** tab: pick your region to see killer and survivor queue times and any bloodpoint bonus, from **Dead by Queue** (deadbyqueue.com). Dead by Queue itself refreshes about every 20 minutes. The header chip shows your region's times on every screen.

Both are free community sites; Uro credits and links them wherever their data appears. Uro reads them politely: codes are cached on your PC for **1 hour** and queue times for **2 minutes** before Uro fetches them again (also across restarts; between queue checks Uro asks for just the small queue list, and regions, bonuses and events once an hour), requests identify as "Uro", and **Refresh** in the app fetches right away and both sites' robots.txt allow it. Before giving Uro to lots of people, it's worth messaging both site owners: DBD Coupons is ad-funded and Dead by Queue offers an API for bots, so they may want to know or have a preferred way.

If a site redesigns and a tab shows an error, the reading code is in `src/feeds.js`.

**Character portraits.** The faint character behind the win-streak ring (in the app and on the OBS overlay) is that character's portrait from the [Dead by Daylight Wiki](https://deadbydaylight.wiki.gg/wiki/Killers). Uro downloads a portrait the first time you pick that character and keeps it in its data folder (`portraits`), so nothing is bundled in the installer. Art © Behaviour Interactive, used under BHVR's fan-content guidelines, which allow non-commercial use; keep Uro free.

## 7. OBS overlay

1. Keep Uro running.
2. In OBS: **Sources › + › Browser**.
3. URL `http://127.0.0.1:47821/overlay`, width **480**, height **150**.

There are four more, each with its own link (the **Overlay** tab copies them): `?show=today` (480 × 130), `?show=challenge` (480 × 130, the challenge picked in Streaks › Challenges) and `?show=build` (480 × 230, the build on the Randomizer tab) and `?show=subscribe` (480 × 130, a small subscribe / follow animation for YouTube, Twitch or both; its words, colours and timing are in the Overlay tab, and "Show it in OBS now" plays it right away).

The overlay updates the moment you log a trial and does a dodge-blur animation every 5 wins. If port 47821 is busy, Uro picks the next free one; the **Overlay** tab always shows the right link.

## Your data

Everything is saved in `%APPDATA%\Uro\uro-data.json`. **Data › Copy backup** gives you a backup you can paste back later or on another PC.

## Develop

```
npm test           # the app's logic: streaks, storage, backups, feeds, updates... (Node, no packages needed)
npm run test:ui    # clicks through every tab in a real Chrome (npm install first); the release workflow runs it too
npm run test:rust  # the Rust parts that need no downloads: overlay server, file safety, start with the computer
npm run dev        # runs the app
```

To work on the interface in preview mode, serve `src/` (for example `npx serve src`) and open `/renderer/index.html` in a normal browser.

Project layout:

```
src/renderer/        the app window (red glow, veins and Wesker eye glint in bg.js)
  app/                 its code: main.js starts it; state.js, ui.js, shell.js are shared; one file per tab in tabs/
src/core/            Uro's engine, running inside the window:
  core.js              what the Electron main process used to do: hotkeys, Steam, feeds, Shrine, backups, updates
  tauri.js             the bridge to the Rust side (window.uro)
  store.js             local JSON storage           steam.js     Steam adept sync
  feeds.js             codes and queue times        social.js    UroWesk uploads and live alerts
  dbd.js / icons.js    game data and icons          portraits.js character portraits
  backups.js / xlsx.js dated backups + spreadsheets updater.js / usage.js
src/shared/          roster, streaks, stats, challenges and overlay cards, shared by app, overlay and website demo
src/overlay/         the OBS overlay page
src-tauri/           the Rust app: tray, start with the computer, files, web requests, notifications,
  src/                 main.rs starts it; app, disk, web, desk, spotify, update: one job each
  nsis/hooks.nsh       the installer's extras
  uro-sys/             overlay server, file safety, autostart, base64 (standard library only)
test/run.js          tests (test/node-sys.js stands in for the Rust side); test/ui.js clicks through the window
```

When Behaviour adds a character, add them to the **end** of the list in `src/shared/roster.js`.

## Not built yet

- **Automatic import from Behaviour's official stats.** Left out on purpose: Behaviour's Terms of Use forbid unapproved tools that pull data from their services, and allow account bans.

## Fonts

Uro uses Saira Stencil One and Saira Semi Condensed from Google Fonts (SIL Open Font License). They load the first time Uro runs with internet and are cached after that.

## Look

RE5-style pause menu, the URO wordmark wearing Wesker's sunglasses (click it: the lenses flash red), animated Uroboros veins in the background. The quote in the menu is a real Albert Wesker line from Resident Evil 5 (or the Resident Evil 4 remake) that changes with your streak.

## Your main (Theme tab)

On first launch Uro asks **Who do you main?** Killer, Survivor, or keep the default look. You can change it any time in the **Theme** tab: pick Killer main or Survivor main, then click your character (search box included).

- **The whole app takes your main's colours:** buttons, menu bar, the liquid in the streak ring, the background veins, and the OBS overlay card. Survivor mains get rolling fog and campfire embers in the background and softer panels; killer mains keep the veins in their killer's colour. Colours live in `src/shared/themes.js` if you want to tweak one.
- **Your main in the menu:** their portrait and name replace the Wesker quote.
- **For you** (Log tab): suggestions for your role: your main's adept, the next streak milestone with them, your next realistic adept (the one you've played most), live bloodpoint bonuses or queue time for your role in your region, and codes you haven't used. Click one to jump straight to it. The Adepts tab lists your role first and the Queues tab highlights your role.
- **Default:** no main keeps the Wesker look with his quotes. Picking The Mastermind as main also keeps it.

**Easter eggs.** Click the URO sunglasses seven times quickly (in the app or on the website) for 7 seconds of Uroboros mode, with any theme, custom ones included; then it eases back to your own look. And picking The Mastermind in the Log dropdown still triggers Uroboros mode, whatever your theme.

## New in 0.12

- **Rust instead of Electron** (Tauri): a much smaller download, far less memory, same app and same data.
- **Starts with your computer**, in the tray: a ticked checkbox in the installer, and Settings › This computer.
- **Tray:** closing the window keeps Uro running (hotkeys, alerts, overlay); right-click the tray icon to quit.
- **Moving over is automatic:** Electron copies update to 0.12 by themselves; logs, name, main and settings stay.
- New downloads: a portable `.exe` for Windows and a `.deb` for Ubuntu/Debian (the zips are gone).

## New in 0.11

- **A streak per character:** every killer and survivor keeps their own win streak. The big ring on the Log tab (and the OBS overlay) shows the streak of the character you've picked; the other stats show your best with them, today, and all killers or survivors together.
- **Streaks tab:** your current and best streak with every character, sortable by current, best, most played or name. Click one to play them.
- **Bring in your streaks:** coming from a spreadsheet or another tracker? On the Streaks tab click "Bring in my streaks" and type your current streak and best ever for each character. Uro carries on from those numbers: a win adds to the current streak, a loss resets it, and your best ever stays.
- **Custom theme** (Theme tab): your own main and second colours, background (veins or fog and embers), font (typewriter or Dead by Daylight) and cursor (Wesker, blade or rounded). Your main stays in the menu.
- **Stats (Streaks › Stats):** win rate, kills per trial, how your trials end, and your best and worst characters (from 5 trials each), the last 30 days next to all time. Solo trials.
- **Challenges (Streaks › Challenges):** win once with each character, or a number of wins; pick the characters, what counts as a win, whether a loss starts it over, and whether earlier logs count. Progress is worked out from your logs, so undo and delete just work.
- **Share:** the button on the ring makes a picture of your streak to copy or save. Nothing is uploaded.
- **A streak per squad:** each group of teammates keeps its own squad streak. Same names in any order or capitalisation are the same squad ("Meg, Kate" = "kate & meg"); squads with no names are grouped as randoms. The ring, the overlay and the Streaks tab (Squads) follow the names you've typed.
- **Spreadsheet backups:** every backup in Documents › Uro Backups now comes with an .xlsx of the same name: Summary (totals plus every killer and survivor), Killers, Survivors, Squads and All trials (made by `src/xlsx.js`, no extra packages).
- **Uroboros easter egg:** seven quick clicks on the URO sunglasses (app and website) give 7 seconds of Uroboros mode on any theme, custom ones included, then the glow drains and the colours glide back to yours. (It used to be three clicks for the Wesker look.)
- **Randomizer:** locking the killer locks their power too (they're one thing); the power's lock is the killer's lock.
- **Power icons fixed:** 16 killers (Nightmare, Pig, Deathslinger, Executioner, Blight, Twins, Trickster, Nemesis, Artist, Dredge, Knight, Skull Merchant, Xenomorph, Good Guy, Krasue, plus Houndmaster and Animatronic made explicit) showed the Trapper's bear trap: their game icon names aren't on the wiki, and the fallback landed on the general "Powers" page. `POWER_FILES` in `src/icons.js` maps them to the right wiki files, list pages are never used as an icon, and cached power icons are cleared once on update.
- **2v8 on the Log tab:** your partner's killer peeks out from behind the ring next to yours, like on the overlay.

## New in 0.10

- **2v8 roster:** only the 16 killers that are in 2v8 (DBD Wiki, December 2026): Trapper, Wraith, Hillbilly, Nurse, Huntress, Spirit, Ghost Face, Oni, Deathslinger, Executioner, Blight, Nemesis, Mastermind, Xenomorph, Good Guy, Dark Lord. The list is `DUO_KILLERS` in `src/shared/logic.js`; add new ones there.
- **Same killer twice:** in 2v8 your partner's list greys out your killer (and yours greys out theirs); hovering says why. No Adept option in 2v8 or squads.
- **Squad wins** count like a 3K or 4K: 3 or 4 of the squad escaping is a win (changeable in Data for now).
- **2v8 overlay:** both killers' portraits peek out from behind the streak ring and change with your picks.
- **Randomizer** (was Builds): click any slot to choose it yourself: a killer, an item, an add-on, or 1 to 4 perks. Everything you didn't choose is randomized on every roll; click a lock to make that slot random again. Survivor builds have no character.
- **Settings** (was Connections): UroWesk's YouTube, Twitch and Discord, and every notification in one place: new UroWesk video, UroWesk live on Twitch, new codes, shrine changes, Uro updates. Clicking a video or live notification opens it.
- **Shrine** shows the real Iridescent Shards icon.
- **Log tab:** a bigger streak ring with the stats underneath; Hotkeys and For you fold away (remembered) with a smooth animation.
- **Removed:** screenshot capture.

How the channel notifications work: YouTube uploads come from the channel's public RSS feed (every 15 minutes, no key needed); Twitch live status comes from decapi.me, a free public helper for Twitch (every 5 minutes). The first check only remembers what's already there.

## New in 0.9

- **2v8 duo streak:** Log › Killer › *2v8 duo*. Enter your partner's name and pick their killer, then log kills out of 8 (buttons 0–8, or Ctrl+Alt+0–8). A win needs the "2v8 duo win" from the Data tab (default 6 of 8).
- **Squad escape streak:** Log › Survivor › *Squad*. Type your squad's names, then log how many of the 4 escaped (buttons, or Ctrl+Alt+Shift+0–4). The win rule is in the Data tab (default all 4).
- Each mode keeps its own streak, separate from solo. **Overlay › mode** follows your last trial, or pick Solo, 2v8 duo or Squad. The duo card shows both killers and names; the squad card shows the squad.
- **Today** on the overlay follows your computer's clock: it rolls over at midnight, after the PC wakes from sleep, and when OBS shows the source again.
- **Builds:** random killer or survivor builds (character, 4 perks, power or item, 2 add-ons that fit). Lock any slot and reroll the rest; hover a slot for its description; Space rerolls. Game data from dbd.tricky.lol (cached a day), icons from the DBD Wiki (cached on disk).
- **Shrine:** the current Shrine of Secrets with icons, owners, descriptions and shard cost, and when it changes. Uro checks daily and right after the reset, and notifies you when it changes.
- **Numpad:** the kill hotkeys work on the numpad too.
- **Log backups:** Documents › Uro Backups gets a dated file (e.g. `Uro logs 2026-12-02 17-40.json`) once a day, before logs are deleted, and when you press *Back up now*. Only your logs are in it. The Data tab shows the last backup and restores one. The 30 newest are kept.
- **Delete logs** (Log tab) removes only your trials; **Delete all data** is in the Data tab.
- **Your name:** asked on first launch, before the theme; shown as "Good morning / afternoon / evening, name" from your computer's clock. Change it in the Theme tab.
- **Character picker:** a popup with portraits and search (Enter picks the first match).
- **Cursor:** shaped and coloured after your main: a sharp blade for killer mains, rounded for survivor mains, Wesker red and gold by default, Uroboros red in Uroboros mode.
- **Uro in the browser** (`/uro/web/`) is the app's own window and core with `web/uro-web.js` in place of the Rust side, so it follows the app. Codes, game data and the Shrine come from the `data` branch, refreshed hourly by `.github/workflows/data.yml`.
- Ads: put your AdSense publisher ID and ad unit IDs in `site/js/ads.js` and rebuild; nothing is loaded until then. `npm run site` also writes `sitemap.xml`, `robots.txt` and (with ads on) `ads.txt`.
- The website is React: pages live in `web/` (`Home.jsx`, `Uro.jsx`, `Download.jsx`, shared parts in `ui.jsx` and `Layout.jsx`). `npm run site` refreshes the live demo from the app and prerenders every page into `site/` (static HTML that React then takes over in the browser). Upload the `site` folder as before.

## Fonts by look

- **Default (Wesker) look and Uroboros mode:** Special Elite, the typewriter font of Resident Evil's in-game files, everywhere, including the OBS overlay.
- **A main's theme:** the Dead by Daylight website's own type: Roboto for text and bold uppercase Roboto Condensed for headings, buttons and the overlay.
- The URO logo with the sunglasses keeps Saira Stencil One.

All are free Google Fonts, loaded when Uro starts.

## Uroboros mode

Pick **Killer › The Mastermind** in the dropdown and Uro switches to Uroboros mode straight away, no win or adept needed. Black Uroboros tentacles reach in from the edges, the veins pulse faster, the panels and gauge throb, the sunglasses glow red and the quotes turn aggressive. The OBS overlay switches to an "Uroboros" card with writhing tendrils and your Mastermind win streak. Every Mastermind win in a row makes it more intense (it maxes out at 5 in a row); a loss calms it down again. Pick another killer (or Survivor) to return to normal.

The win-streak ring is liquid: the red flows around the ring, a won segment pours in and a loss drains them.

## Wesker reacts

After every trial the quote in the menu reacts: a win flashes it gold, a loss shakes it red with "How disappointing." (and harsher lines if you keep losing).

Hotkeys and **Delete all data** are on the Log tab.
