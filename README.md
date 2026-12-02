# Uro

Dead by Daylight streak, adept and challenge tracker by **UroWesk**, for Windows.

- **Streaks:** win streaks for killer and survivor, per character, today's record.
- **Adepts:** all 45 killers and 55 survivors, synced automatically from Steam.
- **Global hotkeys:** log a trial without leaving the game.
- **Screenshot watcher:** spots your end-of-trial scoreboard screenshot and attaches it to the trial you log.
- **OBS overlay:** a live streak card at `http://127.0.0.1:47821/overlay`.
- **Codes:** every active DBD code, from [DBD Coupons](https://www.dbdcoupons.com/), shown as Wesker-style supply cases: click one to search it and the spray inside carries the code (purple antidote = new code). Copy, mark as used, and get a notification when a new one drops.
- **Queue times:** live killer and survivor queue times and bloodpoint bonuses for every region, plus upcoming events, from [Dead by Queue](https://www.deadbyqueue.com/).

Uro never reads game memory, never changes game files and never talks to Behaviour's servers. It reads your public Steam achievements and the screenshot folder you choose. It isn't affiliated with or endorsed by Behaviour Interactive.

---

## 1. Run it (first time)

1. Install **Node.js LTS** from https://nodejs.org (accept the defaults).
2. Unzip this folder somewhere, for example `C:\Uro`.
3. Open the folder, click the address bar, type `cmd` and press Enter.
4. In the window that opens, run:

```
npm install
npm start
```

Uro opens. `npm install` is only needed once.

## 2. Build the installer for urowesk.com

```
npm run dist
```

This creates `dist\Uro-Setup-0.1.0.exe`. Upload that file to urowesk.com as the download.

> Windows SmartScreen will warn people about an unsigned installer ("Windows protected your PC"). To remove the warning, buy a code-signing certificate and add it to the `build` settings in `package.json`. Until then, people click **More info › Run anyway**.

To release an update, raise `"version"` in `package.json` and run `npm run dist` again.

## Website (urowesk.com)

The whole site is in `site/`, styled like the app: a Resident Evil 5 pause menu on the left (Channel: Home, Videos, YouTube, Twitch, Discord · Uro app: Uro, Live demo, Download), tactical panels on the right, the animated veins plus Uroboros tentacles that reach toward your mouse. Type is Special Elite (typewritten, like RE's in-game files) almost everywhere.

- `index.html`: urowesk.com home: your banner and avatar, Subscribe, your latest uploads (a YouTube player that always shows the newest videos from your uploads playlist), your Twitch player (live when you're live), Discord, and the Uro tracker.
- `uro/index.html`: Uro: live demo, features as an RE5 inventory grid, OBS overlay, themes, the Wesker easter egg.
- `uro/download.html`: downloads for Windows, macOS and Linux (picks the visitor's system automatically), live screenshots, features, FAQ, what's new.

Upload everything in `site/` to your host (Netlify, Cloudflare Pages, GitHub Pages, cPanel…).

- **Downloads:** put the six build files in `site/uro/downloads/`, or point `base` in `site/js/release.js` at your GitHub release. That file is the only one to change for a new version.
- **Screenshots are live:** the real app window running with sample data (`site/uro/app/`). After changing the app, run `npm run site`.
- The Twitch player only works on your real domain (Twitch requires it) and shows a link instead when the page is opened from a file.
- The avatar, banner and video player load from YouTube; to host the images yourself, save them into `site/img/` and change the links.

## Updates (Uro updates itself)

Every copy of Uro checks GitHub for a newer release when it starts and every 6 hours.

- **Windows installer (.exe) and Linux AppImage:** the update downloads in the background, a bar says "Uro 0.9.0 is ready · Restart to update", and it installs on restart (or next time Uro closes).
- **Portable zips and macOS:** the bar says "Uro 0.9.0 is out · Download" and opens the download page. macOS only allows apps to update themselves once they're signed with an Apple Developer ID ($99/year); add signing to the workflow later and Mac copies will auto-update too.

**One-time setup:** make the GitHub repo (public), then set its name in two places: `src/config.js` (`repo`) and `package.json` → `build.publish` (`owner`, `repo`).

**Shipping an update:** change `"version"` in `package.json` (e.g. 0.9.0), commit, then `git tag v0.9.0 && git push --tags`. The workflow builds all three systems and publishes the release, including the `latest*.yml` files the app reads. Within a few hours every open copy of Uro sees it. Also bump `version` in `site/js/release.js` so the site links the new files.

## Download and player counts on the site

- **Downloads** are counted by GitHub for every release file. The site adds them up (installer, zips, dmg, AppImage; not the updater's .yml files). With just `repo` set in `site/js/release.js`, this works with no server. Note that auto-updates download the installer too, so the number includes updates.
- **Players** need a tiny server, because only the app knows it's being used. `server/stats-worker` is a Cloudflare Worker (the free plan is plenty). Once a day each copy of Uro sends it a random install ID, its version and the OS, nothing else. Players can turn this off under Connections › Player count.

Deploy the worker (one time, about 5 minutes):

```
npm install -g wrangler
cd server/stats-worker
wrangler login
wrangler d1 create uro-stats          # paste the database_id it prints into wrangler.toml
wrangler d1 execute uro-stats --remote --file=schema.sql
wrangler deploy                       # prints the URL, e.g. https://uro-stats.yourname.workers.dev
```

Then put that URL in `src/config.js` (`statsApi`, so the app pings it) and in `site/js/release.js` (`statsApi`, so the site shows "players this month" and "players all time"). Optional: `wrangler secret put GITHUB_TOKEN` (a token with no scopes) raises GitHub's rate limit for the download count. The counts are cached for 10 minutes.

## Builds for Windows, macOS and Linux

`npm run dist:win`, `npm run dist:mac` and `npm run dist:linux` each build on their own system (a Mac build needs a Mac). Easiest: push the project to GitHub and tag a release (`git tag v0.8.0 && git push --tags`). `.github/workflows/release.yml` builds all three and attaches the six files to the release:

| System | Files |
| --- | --- |
| Windows | `Uro-Setup-0.8.0.exe` (installer), `Uro-0.8.0-win-x64.zip` (portable) |
| macOS | `Uro-0.8.0-mac.dmg`, `Uro-0.8.0-mac.zip` (Apple silicon and Intel) |
| Linux | `Uro-0.8.0-linux-x64.AppImage`, `Uro-0.8.0-linux-x64.zip` |

The builds aren't code-signed, so Windows SmartScreen and macOS Gatekeeper warn on first launch (the download page explains how to get past it). Signing certificates can be added to the workflow later.

## 3. Connect Steam (adepts)

1. In Uro, open **Connections**.
2. Paste your Steam profile link (for example `https://steamcommunity.com/id/yourname`).
3. Click **Sync adepts now**. With "Sync every 30 minutes" on, it keeps itself up to date.

If sync fails, your Steam **Game details** are private. In Steam: **Profile › Edit Profile › Privacy Settings › Game details: Public**.
If you want to keep them private, get your own key at https://steamcommunity.com/dev/apikey and add it under "Sync not working?". The key is stored only on your PC and is never shown to the overlay.

## 4. Screenshots

1. In Steam, check your screenshot key (default **F12**).
2. In Uro, **Connections › Choose folder**, and pick:
   `C:\Program Files (x86)\Steam\userdata\<your id>\760\remote\381210\screenshots`
3. Press F12 on the end-of-trial scoreboard. Uro flashes in the taskbar, and the next trial you log keeps the screenshot.

## 5. Hotkeys (work while DBD is focused)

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

Both are free community sites; Uro credits and links them wherever their data appears. Uro reads them politely: each result is cached on your PC for **1 hour** before Uro fetches it again (also across restarts), requests identify as "Uro", and **Refresh** in the app fetches right away and both sites' robots.txt allow it. Before giving Uro to lots of people, it's worth messaging both site owners: DBD Coupons is ad-funded and Dead by Queue offers an API for bots, so they may want to know or have a preferred way.

If a site redesigns and a tab shows an error, the reading code is in `src/feeds.js`.

**Character portraits.** The faint character behind the win-streak ring (in the app and on the OBS overlay) is that character's portrait from the [Dead by Daylight Wiki](https://deadbydaylight.wiki.gg/wiki/Killers). Uro downloads a portrait the first time you pick that character and keeps it in its data folder (`portraits`), so nothing is bundled in the installer. Art © Behaviour Interactive, used under BHVR's fan-content guidelines, which allow non-commercial use; keep Uro free.

## 7. OBS overlay

1. Keep Uro running.
2. In OBS: **Sources › + › Browser**.
3. URL `http://127.0.0.1:47821/overlay`, width **480**, height **150**.

The overlay updates the moment you log a trial and does a dodge-blur animation every 5 wins. If port 47821 is busy, Uro picks the next free one; the **Overlay** tab always shows the right link.

## Your data

Everything is saved in `%APPDATA%\Uro\uro-data.json`. **Data › Copy backup** gives you a backup you can paste back later or on another PC.

## Develop

```
npm test        # runs the tests (no extra packages needed)
npm start       # runs the app
```

Open `src/renderer/index.html` in a normal browser to work on the interface in preview mode.

Project layout:

```
src/main.js          window, hotkeys, Steam sync, screenshot watcher, overlay server wiring
src/preload.js       the only bridge between the window and the PC
src/store.js         local JSON storage
src/steam.js         Steam achievement sync and adept matching
src/server.js        local OBS overlay server (127.0.0.1 only)
src/watcher.js       screenshot folder watcher
src/feeds.js         codes (DBD Coupons) and queue times (Dead by Queue)
src/shared/          roster and streak/challenge logic, shared by app and overlay
src/renderer/        the app interface (red glow, veins and Wesker eye glint in bg.js)
src/overlay/         the OBS overlay page
test/run.js          tests
```

When Behaviour adds a character, add them to the **end** of the list in `src/shared/roster.js`.

## Not built yet

- **Reading the scoreboard screenshot automatically.** The watcher already catches each screenshot. Recognising the result needs a set of real scoreboard screenshots to train against (killer 0K–4K, survivor escaped and died).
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

**Easter eggs.** Click the URO sunglasses three times quickly to swap your theme for the Wesker look (again to switch back). And picking The Mastermind in the Log dropdown still triggers Uroboros mode, whatever your theme.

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
