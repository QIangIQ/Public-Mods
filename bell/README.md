# QIangIQsBell 0.2.16 (Vermintide 2's The Bell in Darktide)

**Easiest: [download it as one normal zip](https://github.com/QIangIQ/Public-Mods/releases/download/large-mods/QIangIQsBell.zip).** Nothing to join.

**What it does:** Adds a SoloPlay mission set in Vermintide 2's The Bell map.

The map is 898 MB, more than GitHub allows in one file, so it is split into 10 parts.

**Get it:** download all 10 `QIangIQsBell.zip.0xx` files and `JOIN_BELL.bat` into one folder (on GitHub: open each file and press the download button). Then either
- open `QIangIQsBell.zip.001` with 7-Zip or WinRAR (they read the other parts by themselves), or
- double-click `JOIN_BELL.bat`, which makes `QIangIQsBell.zip`.

SHA-256 of the joined zip: `53d692a5a75b7f7047c5a977c00b587d2bd57fcd454cdb78934d00cb21519188`

**Install**
1. Extract into `Warhammer 40,000 DARKTIDE/mods` so you get `mods/QIangIQsBell/QIangIQsBell.mod`.
2. Add `QIangIQsBell` to `mods/mod_load_order.txt`, below `CustomAssets`.
3. Start the game: Custom Assets 3.0.0 or newer patches it in by itself (the map is a Custom Assets build).

**Needs:** Darktide Mod Framework, Custom Assets, SoloPlay. For co-op through Realms: Realms, QIangIQsSyncChannel and Vox Manifold. Optional: QIangIQsSprayerOgryn (boss).

**Play:** start "The Bell (Vermintide 2) - QIangIQ" from the SoloPlay mission list. Blow the brick seal with the breach charge, follow the path to the bell, break its three chain holds, then escape.

**Hotfix 8 (0.2.19, 2026-12-25):** after installing, also extract `QIangIQsBell-0.2.19-hotfix8.zip` into `mods` and overwrite with the game closed. If you use the low-VRAM `lite` overlay, extract hotfix 8 after it. Hotfix 8 replaces all of the Bell's scripts and includes the sky dome. New in hotfix 8: the sky dome no longer shows magenta for players who don't run other glow mods (the Bell now loads the game packages its glow needs before it loads the dome), plus the 0.2.17 physics-lock crash fixes and the 0.2.18 Custom Assets 3.0.0 check. It includes everything from hotfix 7: the host mission used for sky and lighting is a setting (default Archivum Sycorax; restart the game after changing it), the VT2 stormy sky dome (on by default) and an optional VT2 lighting look (off by default) with fog, sun and colour settings, a crash from far hordes when a player is off the main path is fixed, and the navmesh joins the main path into one piece so enemies follow you down stairs and drops (setting). It also includes everything from hotfixes 1 to 6: Havoc mutators no longer crash the Bell at start, renegade snipers and trickle hordes no longer crash it mid-mission, players joining someone else's run no longer crash on the breach charge or the Sprayer Ogryn boss, a melee swing at a pickup on the ground no longer crashes, enemies start once players leave the start building, and the breach charge sits at chest height facing the players (height and turn are in the mod options).

**Low VRAM?** The `lite` folder has an overlay with 512 px textures and simplified meshes, for graphics cards that run out of memory.
