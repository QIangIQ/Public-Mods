# Sister Lacrima: download and install

Puts the Sister Lacrima model on your own characters of the official Sisters Novitiate class. Only you see it. Untested in game by the author since the last update (2026-12-22).

## Install
You need [Darktide Mod Loader](https://www.nexusmods.com/warhammer40kdarktide/mods/19), [Darktide Mod Framework](https://www.nexusmods.com/warhammer40kdarktide/mods/8) and [Custom Assets](https://www.nexusmods.com/warhammer40kdarktide/mods/1200) 3.0.0 or newer.

1. Download **[Lacrima_Base_full.zip](https://github.com/QIangIQ/Public-Mods/releases/download/lacrima/Lacrima_Base_full.zip)** and extract it into `Warhammer 40,000 DARKTIDE\mods` with the game closed.
2. Add `QIangIQsNovitiate` on its own line in `mods\mod_load_order.txt`, below `CustomAssets`.
3. Start the game and pick a Novitiate character. Custom Assets patches the model in by itself while the game starts, so the first start takes longer.

Colours and parts are in the mod options. Type `/lacrima` in chat to see what is loaded.

## Optional colours
Extract these into the same `mods` folder and let it merge. They need the base zip above.
- [LustRose](https://github.com/QIangIQ/Public-Mods/releases/download/lacrima/Lacrima_LustRose_full.zip)
- [BloodRose](https://github.com/QIangIQ/Public-Mods/releases/download/lacrima/Lacrima_BloodRose_full.zip)
- [WhiteRose](https://github.com/QIangIQ/Public-Mods/releases/download/lacrima/Lacrima_WhiteRose_full.zip)

## Updating
Download the zips you use again and extract over the old files. The [changelog](../CHANGELOG.md) says what changed.

## If it does not show up
- You should have `mods\QIangIQsNovitiate\QIangIQsNovitiate.mod`. If there is a second `QIangIQsNovitiate` folder inside the first, the files are one folder too deep.
- `QIangIQsNovitiate` must be below `CustomAssets` in the load order.
- Type `/custom_assets_status` in chat: it lists asset folders that were skipped and why.
- Custom Assets older than 3.0.0 from the "bat" download does not patch by itself: update it.
- Do not copy `hotfix/QIangIQsNovitiate` over it: those files are for an older version.

## If a big download keeps breaking
Save [`INSTALL_Lacrima.bat`](https://github.com/QIangIQ/Public-Mods/raw/main/lacrima/INSTALL_Lacrima.bat) (right-click, **Save link as**) into the `mods` folder and double-click it. It downloads the same files in smaller parts, checks each one and extracts them. Run it again to continue. Steps 2 and 3 above stay the same.

Model by Ryan Reos, belongs to its creator, shared for personal use only.
