# Sister Lacrima: download and install

Puts the Sister Lacrima model on your own characters of the official Sisters Novitiate class. Only you see it. Untested in game by the author since the last update (2026-12-22).

Do not use GitHub's green **Code > Download ZIP** button: that downloads every mod. Use the links below.

## 1. What you need first
- [Darktide Mod Loader](https://www.nexusmods.com/warhammer40kdarktide/mods/19)
- [Darktide Mod Framework](https://www.nexusmods.com/warhammer40kdarktide/mods/8)
- [Custom Assets](https://www.nexusmods.com/warhammer40kdarktide/mods/1200) 3.0.0 or newer
- [7-Zip](https://www.7-zip.org/) (WinRAR also works)

Install those the way their pages say, and check that the game starts with mods.

## 2. The easy way: one file
1. Save [`INSTALL_Lacrima.bat`](https://github.com/QIangIQ/Public-Mods/raw/main/lacrima/INSTALL_Lacrima.bat) (right-click, **Save link as**) into `Warhammer 40,000 DARKTIDE\mods`.
2. Close the game, double-click the file and pick what you want: the default colour, LustRose, BloodRose, WhiteRose.
3. It downloads every part, checks it, and extracts it. If a download breaks, run it again: it keeps the parts that are fine.
4. Go on with step 4, **Turn it on**.

Windows may warn about a file from the internet. It is a plain text script, so you can open it in Notepad first. It needs Windows 10 or 11 and no 7-Zip.

The rest of step 2 and step 3 are for doing it by hand.

### By hand: download these 8 files into one folder (about 465 MB)
- [`QIangIQsNovitiate.zip`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate.zip)
- [`QIangIQsNovitiate_Lacrima_Base_Mesh.zip`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Mesh.zip)
- [`QIangIQsNovitiate_Lacrima_Base_Textures.zip.001`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Textures/QIangIQsNovitiate_Lacrima_Base_Textures.zip.001)
- [`QIangIQsNovitiate_Lacrima_Base_Textures.zip.002`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Textures/QIangIQsNovitiate_Lacrima_Base_Textures.zip.002)
- [`QIangIQsNovitiate_Lacrima_Base_Textures.zip.003`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Textures/QIangIQsNovitiate_Lacrima_Base_Textures.zip.003)
- [`QIangIQsNovitiate_Lacrima_Base_Textures.zip.004`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Textures/QIangIQsNovitiate_Lacrima_Base_Textures.zip.004)
- [`QIangIQsNovitiate_Lacrima_Base_Textures.zip.005`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Textures/QIangIQsNovitiate_Lacrima_Base_Textures.zip.005)
- [`QIangIQsNovitiate_Lacrima_Base_Textures.zip.006`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_Base_Textures/QIangIQsNovitiate_Lacrima_Base_Textures.zip.006)

## 3. Extract
**You need every texture part (`.001`, `.002` and so on) in the same folder, with their names unchanged. One part alone always says it is corrupted, and so does Windows' own extractor: use 7-Zip or WinRAR.**

Close the game. Extract these three into `Warhammer 40,000 DARKTIDE\mods`:
1. `QIangIQsNovitiate.zip`
2. `QIangIQsNovitiate_Lacrima_Base_Mesh.zip`
3. `QIangIQsNovitiate_Lacrima_Base_Textures.zip.001` (only `.001`: 7-Zip reads the other parts by itself)

All three fill the same folder. When asked, merge the folders and replace files. You should end up with:
```
Warhammer 40,000 DARKTIDE\mods\QIangIQsNovitiate\QIangIQsNovitiate.mod
Warhammer 40,000 DARKTIDE\mods\QIangIQsNovitiate\Custom\lacrima\lacrima.unit
```

## 4. Turn it on
1. Open `mods\mod_load_order.txt` and add `QIangIQsNovitiate` on its own line, below `CustomAssets`.
2. With the game still closed, run `CUSTOM_ASSETS_PATCH.bat` in the `Warhammer 40,000 DARKTIDE` folder and wait until it finishes.
3. Start the game and pick a Novitiate character. Type `/lacrima` in chat to see what is loaded. Colours and parts are in the mod options.

## Optional colours
Each colour needs its `_Mesh.zip` and all of its texture parts (about 430 MB). Extract them the same way, then run the patcher again.

**LustRose**
- [`QIangIQsNovitiate_Lacrima_LustRose_Mesh.zip`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_LustRose_Mesh.zip)
- [`QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.001`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_LustRose_Textures/QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.001)
- [`QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.002`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_LustRose_Textures/QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.002)
- [`QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.003`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_LustRose_Textures/QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.003)
- [`QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.004`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_LustRose_Textures/QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.004)
- [`QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.005`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_LustRose_Textures/QIangIQsNovitiate_Lacrima_LustRose_Textures.zip.005)

**BloodRose**
- [`QIangIQsNovitiate_Lacrima_BloodRose_Mesh.zip`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_BloodRose_Mesh.zip)
- [`QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.001`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_BloodRose_Textures/QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.001)
- [`QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.002`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_BloodRose_Textures/QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.002)
- [`QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.003`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_BloodRose_Textures/QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.003)
- [`QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.004`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_BloodRose_Textures/QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.004)
- [`QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.005`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_BloodRose_Textures/QIangIQsNovitiate_Lacrima_BloodRose_Textures.zip.005)

**WhiteRose**
- [`QIangIQsNovitiate_Lacrima_WhiteRose_Mesh.zip`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_WhiteRose_Mesh.zip)
- [`QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.001`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_WhiteRose_Textures/QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.001)
- [`QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.002`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_WhiteRose_Textures/QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.002)
- [`QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.003`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_WhiteRose_Textures/QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.003)
- [`QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.004`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_WhiteRose_Textures/QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.004)
- [`QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.005`](https://github.com/QIangIQ/Public-Mods/raw/main/mods/QIangIQsNovitiate_Lacrima_WhiteRose_Textures/QIangIQsNovitiate_Lacrima_WhiteRose_Textures.zip.005)

## Updating
If only the model changed, download just the `_Mesh.zip` files you use, extract over the old ones and run the patcher again. The [changelog](../CHANGELOG.md) says which files changed.

## If the texture zip says it is corrupted
- A part is missing, renamed, or did not finish downloading. Every part is 90,000,000 bytes (86 MB in Windows) except the last one, which is smaller.
- You opened `.002` or later. Only open `.001`.
- Or skip all of this and use `INSTALL_Lacrima.bat` from step 2.

## If it does not show up
- The files are one folder too deep, for example `mods\QIangIQsNovitiate\QIangIQsNovitiate\`.
- The patcher was not run, or was run while the game was open.
- `QIangIQsNovitiate` is above `CustomAssets` in the load order.
- Do not copy `hotfix/QIangIQsNovitiate` over it: those files are for an older version.

Model by Ryan Reos, belongs to its creator, shared for personal use only.
