# QIQ Companion (second-monitor app)

A Windows desktop app for a second monitor that shows live Darktide data: a top-down map, the squad, enemies by breed, spawn timers, entity caps, mission progress, a scoreboard, charts and saved after-game reports. It reads files written by the in-game mod **QIangIQsCompanionLink**, so the app costs the game nothing and the HUD can stay clean.

Based on Dio's Companion by Dioscurio, rebuilt with a new layout and a new in-game mod. Credit to the original author.

Status: app 0.2.0, Link mod 0.2.0. Tested with recorded data and screenshots. Most panels have not been checked in a live mission yet.

## What is in this folder

| Path | What it is |
|---|---|
| `QIangIQsCompanionLink.zip` | The in-game mod the app needs (the same zip as `mods/QIangIQsCompanionLink.zip`) |
| `app/` | The app source (Electron) |
| `autostart/QIQCompanionLaunch.cs` | Optional: a small Steam launch helper that opens the app when you start the game |
| `LINK-FORMAT.md` | The data format the mod writes, for anyone who wants to read it with their own tools |

## Setup

### 1. Install the in-game mod
1. Install the Darktide Mod Framework (DMF) and Darktide Mod Loader if you do not have them.
2. Extract `QIangIQsCompanionLink.zip` into `Warhammer 40,000 DARKTIDE\mods\`, so you get `mods\QIangIQsCompanionLink\QIangIQsCompanionLink.mod`.
3. Add this line to `mods\mod_load_order.txt`, anywhere below `dmf`:
   ```
   QIangIQsCompanionLink
   ```
   If you use any of the optional mods it reads (below), put it below them.
4. Start the game. In the DMF options for "QIangIQ's Companion Link" you can set the updates per second and pick HUD elements to hide in game.

The mod draws nothing in game. It writes `qiq_companion_fast.txt`, `qiq_companion_slow.json` and a path file to `%APPDATA%\Fatshark\Darktide\`.

### 2. Install the app
1. Install [Node.js](https://nodejs.org/) (LTS, 20 or newer).
2. Download this repository (green **Code** button, **Download ZIP**) and copy the `companion-app` folder somewhere permanent, for example `C:\Games\companion-app`.
3. Open a terminal in `companion-app\app` and run:
   ```
   npm install
   ```
   This downloads Electron and the input-hook library into `app\node_modules` (about 250 MB).
4. Start the app with `QIQ Companion.cmd` (double-click it) or `npm start`.
5. Move the window to your second monitor. It remembers its size and position.

The status bar shows "linked" once the game is running with the mod; it shows "nofile" until the mod has written its first file.

### 3. Optional: open the app with the game
1. Build the helper with the C# compiler that ships with Windows (run from `companion-app\autostart`):
   ```
   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /r:System.Management.dll QIQCompanionLaunch.cs
   ```
   Keep `QIQCompanionLaunch.exe` in the `autostart` folder; it finds the app in `..\app`.
2. In Steam: Darktide, Properties, Launch Options:
   ```
   "C:\Games\companion-app\autostart\QIQCompanionLaunch.exe" %command%
   ```
   Use your own path. Any launch options you already have go after `%command%`.

It starts the app if it is not running, then starts the game as usual.

## Optional mods it reads
None are required. When one is loaded, the matching panels fill in:
- **Strikemap**: map floors when no other map data is present.
- **QIangIQsAnotherScoreboard**: the end-of-mission scoreboard.
- **QIangIQsAutoQuell**: the quell readout.
- **Havoc Auspex**, **Spidey Sense**, **WhosNotReady**, **true_level**, **Replays**: their values in the lobby, squad and alert panels.

## Settings and data
- Settings: `%APPDATA%\QIQ Companion\settings.json`. Set `"mapViewerDir"` there to a folder with `packs\<mission>\topdown.json` files if you have them; otherwise the map uses Strikemap's files.
- Saved after-game reports and learned spawn timings live in the same folder.
- The app closes by itself about 10 seconds after Darktide closes, if it saw the game running (the report of an unfinished mission is saved first). Untick **Close with Darktide** in the Window menu to keep it open.
- The Input panel uses a global keyboard and mouse hook to show which keys you press. Nothing is stored or sent. Turn it off with `"inputPanel": false` under `options` in the settings file (restart the app).
- The only network use is the optional "Share my game feed" mode (Window menu), which serves your three data files over HTTP on port 47610 with a key so a friend can watch your game in their own copy of the app.

## Notes
- Ability icons beside the squad cooldown bars are not included; the bars work without them.
- Host-only panels (terror event countdowns, spawn plan, director) only fill in when you host the game (for example with SoloPlay). On Fatshark servers the app estimates spawn timers from what your client sees.
- Run the tests with `npm test` in `companion-app\app`.
