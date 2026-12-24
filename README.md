# Public Mods

Darktide mods by QIangIQ, each a separate zip in [`mods/`](mods). Dioscurio's mods (`Dioscurio-*` zips) are kept apart in their own folder, [`dioscurio/`](dioscurio).

The QIQ Companion second-monitor app, its in-game mod and setup steps are in [`companion-app/`](companion-app).

Sister Lacrima (Novitiate model) comes in several files: download and install steps are in [`lacrima/`](lacrima).

## Install
1. Install the Darktide Mod Framework (DMF) and Darktide Mod Loader.
2. Unzip a mod into `Warhammer 40,000 DARKTIDE\mods\` so you get `mods\<ModName>\<ModName>.mod`.
3. Add the mod name on its own line to `mods\mod_load_order.txt`, below `dmf`.
   Mods that depend on others (for example anything using `QIangIQsSyncChannel`) must come after them.

## Load order
DMF loads `mod_load_order.txt` from top to bottom; the dependencies written in a `.mod` file do not reorder anything. Put each mod below the ones it uses. Recommended fragment (everything marked optional can be left out):

```
dmf
CustomAssets                # optional: only for mods with custom models/icons
QIangIQsSyncChannel         # needed by the mods that sync between players
QIangIQsNovitiate           # below CustomAssets
QIangIQsJavelin
QIangIQsSwordShield
QIangIQsBell                # below CustomAssets and below SoloPlay if you use it
```

- `QIangIQsNovitiate` (8.0.0) puts the Sister Lacrima model on your own characters of the official Novitiate class. It needs Custom Assets 3.x; download the code zip plus the `_Mesh` and `_Textures` zips of each model set you want (step by step, with direct links: [`lacrima/`](lacrima)).
- `QIangIQsJavelin` and `QIangIQsSwordShield` do not need `SimpleAudio` or any other helper mod; Custom Assets only adds the models and icons.

## Single-file fixes (2026-10-27)
Loose copies of the `.lua` files that changed, under [`hotfix/`](hotfix). Each one goes to the same relative path under `Warhammer 40,000 DARKTIDE\mods\` (the folder inside `hotfix/` is the mod folder). Close the game first. No Custom Assets patcher run is needed for these.

## Notes
- Removed on 2026-12-24 (their models can't be shared, so the code alone did nothing): `QIangIQsAlienQueen`, `QIangIQsHornet`, `QIangIQsAnubis`, `QIangIQsDominanceAnubis`, `QIangIQsAnkha`, `QIangIQsKulveTaroth`, `QIangIQsFactory`, `QIangIQsWallclimber`, `QIangIQsSkullRuneblade`, `QIangIQsPhotoMode`. Older lines below that name them are history.
- `QIangIQsAnotherScoreboard` is based on AnotherScoreboard and `QIangIQsMultiBind` is based on MultiBind by Seph. Credit to their original authors.
- The `*Prime`, `QIangIQsEmber` and `QIangIQsEmberWF` mods contain character models and textures converted from other games. They belong to their respective owners and are shared for personal use only.
- Suites bundle mods by other authors (for example AutoLoot, BetterLoadouts, DynamicCrosshair, LookAround, NumericUI). Credit to their original authors.
- The Sister Lacrima model in the `QIangIQsNovitiate_Lacrima_*` zips was made by Ryan Reos and belongs to its creator; shared for personal use only.
- Mods with models, textures or audio from other games (CS2, Horizon Walker, Warframe, Genshin Impact, Satisfactory, Boltgun, Mullet Mad Jack and others) contain material that belongs to its owners, shared for personal use only.

## Recently added
**2026-12-24**
- 23 mods that were code only now include their models, in the Darktide 1.14 format that Custom Assets 3.0.0 reads: EleanorGemini, MarieGemini, Jade, MesaHeirloom, ValkyrHeirloom, YareliPrime, ValkyrClaws, EphemeraGallery, HaloGallery, SyandanaGallery, Ordis, Torid, WarframeArsenal, Navia, MeleeArsenal, SpearArsenal, ArknightsEmber, ZhuangFangyi, Roadhog, Heavy, Yvonne, MakimaBean, VerdictAxe. Jade, MarieGemini and SyandanaGallery are over GitHub's size limit, so they are in parts in their own folders under `mods/` (run the JOIN file, or take the one-zip download from the `large-mods` release). If an older copy of one of these said "unknown custom asset", download it again.

**2026-12-23**
- Updated: `QIangIQsAC6HUD` 0.1.7: the AC6 sortie page (mission lobby) shows the mission's own picture in the frame in the middle of the mission card, which was empty. Also in this update (0.1.6): Ayre has 10 lines for a boss kill and 9 for a Trapper kill, in random order. Not yet tested in a live mission.
- `QIangIQsGeneralEnemyOutliner` is no longer in `QIangIQsUtilitySuite`; it is only a standalone mod now (like `QIangIQsCookedMacroManager` and `QIangIQsGeneralEnemyTracker`). To keep enemy outlines, install `QIangIQsGeneralEnemyOutliner.zip` and add `QIangIQsGeneralEnemyOutliner` to `mod_load_order.txt`; your outline settings are read from its own name.
- `QIangIQsGeneralEnemyOutliner` and `QIangIQsGeneralEnemyTracker` are listed in the mod menu under their folder names.
- The Mastery button (Go To Mastery, the way to Hadron's mastery menu from the inventory) in `QIangIQsArmourySuite` starts on again. It was switched off on 2026-12-22 under the label "Armoury shortcut keys"; if it is still off for you, turn it on in Mod Options.
- Suites and `QIangIQsAntiSpecialist`: a PC with a file named `QIangIQs_keep_my_settings.txt` in the `mods` folder is skipped by the one-time switch-offs. Not yet tested in game.

**2026-12-22**
- Removed from the suites: Weapon macros (`QIangIQsCookedMacroManager`, was in the Utility Suite), the Rinda Karnak kit (`QIangIQsRindaKarnak`, was in the Havoc Tools Suite), the two-handed chainsword (`QIangIQsChainsword2h`) and the Sprayer Ogryn boss (`QIangIQsSprayerOgryn`). `QIangIQsWeaponSuite` held only those last two, so it is retired: delete its folder and its line in `mod_load_order.txt`. All four are still available as their own mods. Your saved settings for them stay in `user_settings.config` under their own names.
- These suite features now start off, and are switched off once for existing installs (turn back on in Mod Options; your choice is kept after that): Ability duration timer, Accuracy readout, Range finder, Toughness overflow meter, Toughness rate dial (`QIangIQsCombatHUD`); Account names next to characters (`QIangIQsLobbySuite`); Armoury shortcut keys, Buy until a rating (`QIangIQsArmourySuite`); Auto quell (`QIangIQsUtilitySuite`); Twins fixes (`QIangIQsHavocToolsSuite`). Not yet tested in game.
- `QIangIQsAntiSpecialist` and the Anti-Specialist feature in `QIangIQsUtilitySuite` now start off: every counter (Trapper, Poxburster, Pox Hound, Mutant, Sniper) is off by default and switched off once for players who had them on, and the suite switches the feature off once. Turn on what you want in Mod Options; your choice is kept after that. Not yet tested in game.
- Fixed in all suites: if a standalone mod's folder was deleted but its name was still in `mod_load_order.txt` below the suite, the suite left that feature to the missing mod and nothing ran it. The suite now checks the standalone's files are really there. Not yet tested in game.
- Suites now keep their own settings (all 12 suites): each suite feature is registered under its own name (`<mod>__suite`) with its own saved settings, so a suite and a standalone copy of the same mod never share a name or a config again. The first time the new version starts, each feature copies your existing settings for that mod once, so nothing has to be redone. Each feature still has its on/off switch in the suite, and a feature whose standalone is installed is left to the standalone. Not yet tested in game.
- Fixed in all suites (`QIangIQsArmourySuite`, `QIangIQsCameraSuite`, `QIangIQsCombatHUD`, `QIangIQsCrosshairSuite`, `QIangIQsHUDSuite`, `QIangIQsHavocToolsSuite`, `QIangIQsLobbySuite`, `QIangIQsMarkersSuite`, `QIangIQsTalentSuite`, `QIangIQsUtilitySuite`, `QIangIQsVisualSuite`, `QIangIQsWeaponSuite`): a suite broke the standalone copy of a mod it also contains (for example the Utility Suite with a standalone Enemy Outliner, Macro Manager or Auto Quell), and switching a suite feature or the whole suite off kept the standalone switched off even after the suite was removed. Now a suite leaves any feature whose standalone mod is installed to that mod, and no longer saves its features in DMF's disabled mods list; it also clears the entries older versions left there. If a standalone still won't turn on after an older suite: Options > Mod Options, switch it back on, or remove its name from `disabled_mods_list` in `%APPDATA%\Fatshark\Darktide\user_settings.config`. Not yet tested in game.
- Updated: `QIangIQsNovitiate` (Sister Lacrima model on the Novitiate class), now split so updates stay small: `QIangIQsNovitiate.zip` (code), `QIangIQsNovitiate_Lacrima_<Set>_Mesh.zip` (about 8 MB each) and `QIangIQsNovitiate_Lacrima_<Set>_Textures` (split into parts) for Base (needed), LustRose, BloodRose and WhiteRose. Hand update: her own glove is now fitted to the game's hand and finger bones (only the `_Mesh` zips changed). Not yet tested in a live mission.

**2026-12-21**
- Fixed: the standalone copies made from the suites could not load their extra script files (for example `QIangIQsGeneralEnemyOutliner` spammed "attempt to index upvalue 'ModUtils' (a boolean value)"). Re-download: `QIangIQsAntiSpecialist`, `QIangIQsAutoQuell`, `QIangIQsChatOutput`, `QIangIQsChestPreview`, `QIangIQsCookedMacroManager`, `QIangIQsGeneralEnemyOutliner`, `QIangIQsHitboxView`, `QIangIQsMemoryDoctor`, `QIangIQsMortisHavocBuffs`, `QIangIQsRichPresence`, `QIangIQsRindaKarnak`, `QIangIQsSpecialTracer`, `QIangIQsSpillway`, `QIangIQsSprayerOgryn`, `QIangIQsTalentHeat`, `QIangIQsToughnessGauge`, `QIangIQsTrappers`.
- New standalone: `QIangIQsSupplyReadout` (was only in the Utility Suite).
- Updated: `QIangIQsAC6HUD` 0.1.5: Dreg captains get a boss bar, a captain's ACS bar follows the void shield, the current objective stays on screen with markers, and holding Tab shows an AC6-style scoreboard. Not yet tested in a live mission.
- Updated: `QIangIQsAC6HUD` 0.1.4: the AP number shows your current health / max health by default (switch under Gauges). Not yet tested in a live mission.
- New: `QIangIQsMarkersSuite` (Markers AIO and Chest Preview on one settings page).
- Updated: `QIangIQsSyncChannel`, `QIangIQsAnotherScoreboard`, `QIangIQsBismuthSword`, `QIangIQsControlPanel`, `QIangIQsCritGauge`, `QIangIQsSpeedGauge`, `QIangIQsDangerZones`. SyncChannel 2.0.1 and AnotherScoreboard 1.2.8-qiangiq.7 go together.
- Audio fix (works with any SimpleAudio version): `QIangIQsBoltgunBolter`, `QIangIQsBoltgunChainsword`, `QIangIQsBoltgunFlamer`, `QIangIQsBoltgunPlasmaPistol`, `QIangIQsBoltgunPowerSword`, `QIangIQsFingerGun`, `QIangIQsMMJArcadePistol`, `QIangIQsMMJBat`, `QIangIQsMMJChainPistol`, `QIangIQsMMJDoubleBarrel`, `QIangIQsMMJFlameKatana`, `QIangIQsMMJIceKatana`, `QIangIQsMMJKatana`, `QIangIQsMMJMagicGlove`, `QIangIQsMMJMinigun`, `QIangIQsMMJPistol`, `QIangIQsMMJRifle`, `QIangIQsMMJShotgun`, `QIangIQsMMJSilencedUzi`, `QIangIQsMMJSniper`, `QIangIQsMMJUzi`, `QIangIQsRaidenShogun`, `QIangIQsStimms`, `QIangIQsTaunts`.
- Suites updated (features regrouped by purpose): `QIangIQsCombatHUD`, `QIangIQsCrosshairSuite`, `QIangIQsHUDSuite`, `QIangIQsVisualSuite`, `QIangIQsWeaponSuite`, `QIangIQsCameraSuite`, `QIangIQsTalentSuite`, `QIangIQsHavocToolsSuite`, `QIangIQsArmourySuite`, `QIangIQsLobbySuite`, `QIangIQsUtilitySuite`.
- Standalone copies updated from the suite versions: `QIangIQsAllyLaser`, `QIangIQsAntiSpecialist`, `QIangIQsAutoQuell`, `QIangIQsChatOutput`, `QIangIQsChestPreview`, `QIangIQsCookedMacroManager`, `QIangIQsEnemyBeams`, `QIangIQsGeneralEnemyOutliner`, `QIangIQsHideTeamPanels`, `QIangIQsMemoryDoctor`, `QIangIQsMortisHavocBuffs`, `QIangIQsRearview`, `QIangIQsRichPresence`, `QIangIQsRindaKarnak`, `QIangIQsSpillway`, `QIangIQsSprayerOgryn`, `QIangIQsToughnessGauge`.
- All untested in game unless the mod's own page says otherwise.

**2026-12-21**
- New: [`companion-app/`](companion-app): the QIQ Companion second-monitor app (source), its in-game mod `QIangIQsCompanionLink` 0.2.0 and setup instructions. Not yet tested in a live mission.

**2026-12-20**
- Updated: `QIangIQsAC6HUD` 0.1.3: for a crash reported with an older SimpleAudio installed next to it. Its audio now uses its own declarations, so any SimpleAudio version is safe, and its runtime DLLs stay loaded even if one fails to start. Not yet tested in a live mission.
- Updated: `QIangIQsAC6HUD` 0.1.2: a voice line when a boss or a Trapper dies, a fixed centre dot for melee, AC6 subtitles, and it hides the rest of the HUD while it draws (panels a mod draws on its own screen layer stay visible). Contains audio and textures taken from ARMORED CORE VI, shared for personal use only. Not yet tested in a live mission.

**2026-12-16**
- New: `QIangIQsChestPreview`, `QIangIQsControlPanel`, `QIangIQsDirectorReadout`, `QIangIQsMainPathGuard`, `QIangIQsMinigameSolver`, `QIangIQsOperationsHavoc`, `QIangIQsShowcaseCam`, `QIangIQsSprintSlide`, `QIangIQsAutoTag360`, `QIangIQsAK47`, `QIangIQsAhram`, `QIangIQsHorizonBlades`, `QIangIQsHorizonGuns`, `QIangIQsHorizonOrbs`, `QIangIQsRaidenShogun`, `QIangIQsStimms`, `QIangIQsStingerHounds`. `QIangIQsHorizonBlades` is split into parts (see its folder).
- New suites (each bundles several mods on one settings page; install a suite or the single mods inside it, not both): `QIangIQsArmourySuite`, `QIangIQsCameraSuite`, `QIangIQsCombatHUD`, `QIangIQsCrosshairSuite`, `QIangIQsHUDSuite`, `QIangIQsHavocToolsSuite`, `QIangIQsLobbySuite`, `QIangIQsTalentSuite`, `QIangIQsUtilitySuite`, `QIangIQsVisualSuite`, `QIangIQsWeaponSuite`. `QIangIQsHavocToolsSuite` and `QIangIQsLobbySuite` leave out features that are not public.
- Updated: `QIangIQsAnotherScoreboard`, `QIangIQsAudioMixer`, `QIangIQsAutoTag`, `QIangIQsBismuthSword`, `QIangIQsButterflyKnife`, `QIangIQsCompanionLink`, `QIangIQsDangerZones`, `QIangIQsGuaranteeSuite`, `QIangIQsHorizonMaulShields`, `QIangIQsInstantCharacterChange`, `QIangIQsModGallery`, `QIangIQsTaunts`, `QIangIQsBoltgunPowerSword`, `QIangIQsMMJKatana`, `QIangIQsGeneralEnemyTracker`, `QIangIQsVoicelineSpammer9000`, `QIangIQsHorizonStaffs`, `QIangIQsBayonet`, `QIangIQsBowieKnife`, `QIangIQsChainLaspistol`, `QIangIQsChainaxe2h`, `QIangIQsDeagle`, `QIangIQsEmber`, `QIangIQsFlamerPistol`, `QIangIQsGlock`, `QIangIQsJavelin`, `QIangIQsMaccabianHelmet`, `QIangIQsPowerAxe`, `QIangIQsReviveDance`, `QIangIQsSprays`, `QIangIQsStiletto`, `QIangIQsSurf`.
- Rebuilt with models converted for game update 1.14 and Custom Assets 3.0: `QIangIQsOraxia`, `QIangIQsShardStaff`, `QIangIQsScumHook`, `QIangIQsPaimon`, `QIangIQsBismuthRelicBlade`, `QIangIQsCitlali`, `QIangIQsCitrinePrime`, `QIangIQsDiamondSword`, `QIangIQsDvaMech`, `QIangIQsEmberWF`, `QIangIQsGoldenBloodSword`, `QIangIQsGrendelPrime`, `QIangIQsOctaviaPrime`, `QIangIQsPrototype`, `QIangIQsSevagothPrime`, `QIangIQsVorunaPrime`, `QIangIQsWispPrime`.
- Standalone copies updated from the suite versions: `QIangIQsCoherencyZone`, `QIangIQsHitboxView`, `QIangIQsSpecialTracer`, `QIangIQsTalentHeat`, `QIangIQsTrappers`, `QIangIQsTreeZoom`, `QIangIQsTwinShields`.
- Models and textures in all of the above were converted to the 1.14 format; zips uploaded earlier still had pre-1.14 materials that Custom Assets 3.0 skips. All untested in game unless the mod's own page says otherwise.

**2026-12-15**
- `QIangIQsMeltaHandling` 1.2.0 (updated): adds a boss weakspot aim lock for the retail Meltagun. While charging or firing (or braced, by setting) it eases your aim onto the nearest visible boss weakspot within 20 m (heads, the Beast of Nurgle's weakspot and tongue, the houndmaster's canister). Other enemies are ignored. Untested in game.

**2026-12-09**
- `QIangIQsMeltaHandling` (new): for the retail 1.14 Meltagun. No turn-speed cap while firing, recoil climb and side-to-side drift countered through your aim (works on public servers), no gun sway, reload re-pressed until it starts, optional no spread. Untested in game.

**2026-12-07, second round** (game update 1.14)
- `QIangIQsTwinShields`: 1.14 damage crash fix (keeps every return value of the damage function).
- `QIangIQsDangerZones`: pox gas check fix. `QIangIQsGeneralEnemyTracker` and `QIangIQsGeneralEnemyOutliner`: the new 1.14 Poxwalker Spewer. `QIangIQsCookedMacroManager`: 1.14 Dauntless and crossbow weapons.
- `QIangIQsSpillway`: physics-thread crash fix. `QIangIQsChainsword2h`: hub crash fix (template renamed). `QIangIQsTalentHeat`: heat text no longer sticks to the screen edge. `QIangIQsMemoryDoctor`: overlay key now F7, startup notes go to the log.
- Name and text updates: `QIangIQsAntiSpecialist`, `QIangIQsHitboxView`, `QIangIQsRichPresence`, `QIangIQsTreeZoom`.
- All untested in game unless the mod's own page says otherwise.

**2026-12-07** (game update 1.14)
- Updated for 1.14: `QIangIQsAutoTag`, `QIangIQsDangerZones`, `QIangIQsUltraHavoc` (Havoc buff templates moved in 1.14), `QIangIQsDeagle`, `QIangIQsGlock`, `QIangIQsTorid`, `QIangIQsAnotherScoreboard`, `QIangIQsMartyrdom`, `QIangIQsPoE2Tree`, `QIangIQsLegacyTalents` (talent frame icon path moved in 1.14) and `QIangIQsTeamCooldownBars`.
- Also updated with changes made since the last upload: `QIangIQsActionLookupFix`, `QIangIQsAudioMixer`, `QIangIQsBuffExpiryFlash`, `QIangIQsChainLaspistol`, `QIangIQsChainaxe2h`, `QIangIQsCompanionLink`, `QIangIQsCritGauge`, `QIangIQsCrossbow`, `QIangIQsDauntlessMaul`, `QIangIQsFactory`, `QIangIQsFingerGun`, `QIangIQsFlamerPistol`, `QIangIQsGuaranteeSuite`, `QIangIQsInstantCharacterChange`, `QIangIQsJavelin`, `QIangIQsMMJChainPistol`, `QIangIQsMMJPistol`, `QIangIQsMaccabianHelmet`, `QIangIQsMeleeArsenal`, `QIangIQsOrdis`, `QIangIQsPowerAxe`, `QIangIQsSkullRuneblade`, `QIangIQsSpeedGauge`, `QIangIQsSprays` (wall decals need Custom Assets), `QIangIQsSquadVitals`, `QIangIQsStubRifle`, `QIangIQsSurf`, `QIangIQsSwordShield`, `QIangIQsVoicelineSpammer9000`, `QIangIQsWallclimber`, `QIangIQsWarframeArsenal`, `QIangIQsYareliPrime`.
- Mods with Custom Assets models still carry their pre-1.14 compiled models. All of these are untested in game unless the mod's own page says otherwise.

**2026-12-04**
- New: `QIangIQsAC6HUD`: the ARMORED CORE VI combat HUD, scan (key V), mission intro and system voice on foot, without the mech. Contains audio and textures taken from ARMORED CORE VI, shared for personal use only. Not yet tested in a live mission.

**2026-12-01**
- New: `QIangIQsAudioMixer`, `QIangIQsDangerZones`, `QIangIQsAutoTag`, `QIangIQsAllyLaser`, `QIangIQsSquadVitals`, `QIangIQsTeamCooldownBars`, `QIangIQsHideTeamPanels`, `QIangIQsCritGauge`, `QIangIQsSpeedGauge`, `QIangIQsHoneycombII`, `QIangIQsHoneycombIII`, `QIangIQsHereticStrikeTeam`, `QIangIQsRindaKarnak`, `QIangIQsMaccabianHelmet` (needs Custom Assets) and `QIangIQsCompanionLink` (needs the QIQ Companion app).
- Updated: `QIangIQsSyncChannel` (works with older Vox Manifold versions without temporary watches: party members still sync), `QIangIQsHoneycombI`, `QIangIQsHitboxView`, `QIangIQsCookedMacroManager`, `QIangIQsToughnessGauge`, `QIangIQsRearview`, `QIangIQsIsoCam`, `QIangIQsBoltgunFlamer`, `QIangIQsBowieKnife`, `QIangIQsButterflyKnife`, `QIangIQsStiletto`, `QIangIQsBayonet`.
- All of these are untested in game unless the mod's own page says otherwise.

**2026-11-20**
- Dioscurio's mods are now here too, as `Dioscurio-*` zips in [`dioscurio/`](dioscurio): `DioProfiler` (per-mod frame profiler), `DiosPotato` (render settings below what the menu allows), `DiosSimplePowah`, `DiosWardrobe` (For the Drip by Adspartan, MIT, with Vox Manifold outfit sharing) and `DiosWardrobeExtra`, `EquipCrashGuard`, `DiosHavocTracker`, `DiosSorter`, `DiosMarkerTool`, `DiosHandholder`, `DiosWarpSickness` and `FoxyJumpscareMod`.
- Also here: `DiosFixedAura`, `DiosFixedCaptainShield` and `DiosFixedCursedBlade` (Aura, Captain Shield and Cursed Blade by Seph) and `DiosFixedForTheEmperor` (For the Emperor by Seventeen), each with the original author's permission. They register under the original mod ids, so remove the original folder before installing one.
- `DiosWarpSickness` and `FoxyJumpscareMod` are **source only**: the art and audio they use belong to Supercell, Scott Cawthon and other rights holders, and are not redistributed here. Both carry an `assets/README.txt` saying what is missing and where it came from. They install and run without those files; the missing parts simply do not draw or make a noise.

**2026-11-13**
- New: `QIangIQsReviveDance` 0.1.0 (your character dances California Gurls while you revive or free a teammate; only you see it). Needs Custom Assets (3.0.0 or newer patches by itself when the game starts). The dance motion is retargeted from a Helldivers 2 community emote mod.
**2026-11-12**
- QIangIQsAntiSpecialist 0.3.2: fixes a possible crash (raycasts no longer run while the physics thread is busy); tuning log now off by default.
**2026-11-09**
- New tools: `QIangIQsAntiSpecialist` (counters for Trapper, Poxburster, Pox Hound and Mutant), `QIangIQsAutoQuell` (automatic quelling for Psyker staves, stop percentage per staff, optional Warp Siphon toggle), `QIangIQsBuffExpiryFlash` (flash when an attack buff from an action runs out), `QIangIQsToughnessGauge` (toughness speedometer on the HUD), `QIangIQsRichPresence` (Discord Rich Presence, no DLL needed).
- New CS2 weapons: `QIangIQsButterflyKnife` 1.8.10, `QIangIQsBayonet`, `QIangIQsStiletto`, `QIangIQsBowieKnife` (Combat Knife, optional Duelling Swords for the Butterfly Knife), `QIangIQsDeagle` and `QIangIQsGlock` (pistols). They need Custom Assets (3.0.0 or newer patches by itself when the game starts). CS2 sounds play through `SimpleAudio` if you have it.
- New: `QIangIQsModelSync` 2.0.0 (party members see each other's QIangIQ model and weapon replacer mods; needs `QIangIQsSyncChannel` and Vox Manifold), `QIangIQsStatTotals` (HUD box with your live combined stat totals), `QIangIQsMMJHud` (Mullet Mad Jack style HUD frame; split into parts, see [`mods/QIangIQsMMJHud`](mods/QIangIQsMMJHud)).
- The CS2 weapons contain models, animations and sounds from Counter-Strike 2, and `QIangIQsMMJHud` contains art and sound from Mullet Mad Jack. They belong to their respective owners.
- Updated: `QIangIQsTrappers` (now with its own Trapper auto-dodge), `QIangIQsFingerGun` 0.1.2, `QIangIQsMMJPistol` 0.1.1, `QIangIQsMMJChainPistol` 0.1.1, `QIangIQsTaunts`, `QIangIQsTalentHeat`, `QIangIQsCoherencyZone`, `QIangIQsBismuthSword`.
- The Bell: hotfix 7 in [`bell/`](bell) (new VT2 sky and lighting options, host mission setting, a far-horde crash fix, navmesh fix). Custom Assets 3.0.0 or newer patches it in by itself at the next game start.
**2026-11-04**
- New custom weapons: `QIangIQsFingerGun`, the `QIangIQsMMJ*` weapons (Arcade Pistol, Bat, Chain Pistol, Double Barrel, Flame Katana, Ice Katana, Katana, Magic Glove, Minigun, Pistol, Plasma Gun, Rail Gun, Rifle, Shotgun, Silenced Uzi, Sniper, Uzi) and the `QIangIQsBoltgun*` weapons (Bolter, Chainsword, Flamer, Plasma Pistol, Power Sword). `QIangIQsTaunts` adds taunts. `QIangIQsHorizonMaulShields` adds maul and shield skins.
- These contain art and sound from Mullet Mad Jack, Warhammer 40,000: Boltgun and Horizon Walker. They belong to their respective owners.
- `QIangIQsMMJPlasmaGun` and `QIangIQsMMJRailGun` are split into parts: see [`mods/QIangIQsMMJPlasmaGun`](mods/QIangIQsMMJPlasmaGun) and [`mods/QIangIQsMMJRailGun`](mods/QIangIQsMMJRailGun).
- New weapons: `QIangIQsStubRifle`, `QIangIQsChainaxe2h`, `QIangIQsChainsword2h`, `QIangIQsDauntlessMaul`. They turn unreleased game weapons into usable ones and have not been tested in game yet, so expect bugs.
- New crash fixes: `QIangIQsActionLookupFix` (crash on Fatshark servers when weapon mods are loaded) and `QIangIQsAbilityPackagePin` (crash when a grenade or ability package unloads while still in use).
- New tools: `QIangIQsCoherencyZone` (filled circle showing coherency range), `QIangIQsTrappers` (overlay for Trappers: target, net loaded, firing range), `QIangIQsHitboxView` (shows enemy hit shapes coloured by armour), `QIangIQsPhotoMode`, `QIangIQsTreeZoom`.
- Updated from the current versions: `QIangIQsAnubis`, `QIangIQsBismuthSword`, `QIangIQsChainLaspistol`, `QIangIQsCrossbow`, `QIangIQsEmber`, `QIangIQsEnemyBeams`, `QIangIQsFlamerPistol`, `QIangIQsInstantCharacterChange`, `QIangIQsJavelin`, `QIangIQsMeltagun`, `QIangIQsOraxia`, `QIangIQsPowerAxe`, `QIangIQsPrototype`, `QIangIQsRearview`, `QIangIQsShardStaff`, `QIangIQsSpecialTracer`, `QIangIQsSpillway`, `QIangIQsSwordShield`, `QIangIQsTalentHeat`, `QIangIQsTwinShields`, `QIangIQsVoicelineSpammer9000`, `QIangIQsWallclimber`. These zips also drop leftover development files.

**Earlier**
- **The Bell map** (`QIangIQsBell` 0.2.16, Vermintide 2's The Bell): too big for one file, so it is in [`bell/`](bell) as 10 parts plus a join script. See [`bell/README.md`](bell/README.md).
- `QIangIQsNovitiate`: older Zealot-variant versions (F8 class, own talent tree) were replaced on 2026-12-07 by 8.0.0, which only adds the Sister Lacrima model to the official Novitiate class.
- `QIangIQsJavelin` (throwing spear) and `QIangIQsSprayerOgryn` (enemy used by The Bell map). `QIangIQsCrossbow`, `QIangIQsFlamerPistol`, `QIangIQsAnotherScoreboard`, `QIangIQsSyncChannel`, `QIangIQsSwordShield` and `QIangIQsPowerAxe` were updated.
- Mods with custom models (Novitiate, Javelin, Crossbow, Flamer Pistol, SwordShield: heater shield and HUD icon) need Custom Assets. Version 3.0.0 or newer patches them in by itself when the game starts; there is nothing to run.
- Weapons: `QIangIQsCrossbow`, `QIangIQsFlamerPistol`, `QIangIQsMeltagun`, `QIangIQsSwordShield`, `QIangIQsChainLaspistol`, `QIangIQsPowerAxe`.
- Utilities: `QIangIQsSpillway`, `QIangIQsTalentHeat`, `QIangIQsInstantCharacterChange`. `QIangIQsEnemyBeams` was updated.
- The new weapons are fresh and may still have bugs; report them in the Discord.
