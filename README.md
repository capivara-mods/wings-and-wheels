<div align="center">

<img src="docs/images/logo.png" width="128" alt="Logo of Wings & Wheels">

# Wings & Wheels

**Five vehicles for Minecraft Bedrock, built in your own hangar: biplane, gyrocopter, buggy, speedboat and hot-air balloon.**

[![CurseForge](https://img.shields.io/badge/CurseForge-download-F16436)](https://www.curseforge.com/minecraft-bedrock/addons/wings-wheels)
[![Minecraft Bedrock](https://img.shields.io/badge/Minecraft%20Bedrock-26.50%2B-3C8527)](#requirements)
[![Languages](https://img.shields.io/badge/Languages-EN%20|%20PT--BR-D9534F)](#in-game-guide)
[![License](https://img.shields.io/badge/License-All%20rights%20reserved-lightgrey)](LICENSE)

**English** · [Português](README.pt-BR.md)

<img src="docs/images/cover.webp" alt="Wings & Wheels cover: the five vehicles" width="100%">

</div>

## Download

**[Get it on CurseForge](https://www.curseforge.com/minecraft-bedrock/addons/wings-wheels)**, open the `.mcaddon` file and Minecraft imports both packs. Then turn on the behavior pack and the resource pack in your world settings.

### Requirements

- Minecraft Bedrock 26.50 or newer.
- No cheats, commands or experimental toggles.
- Works in single-player worlds and on dedicated servers.

## What it does

- **Teco-teco biplane.** 2 seats. Fly where you look, with the hotbar slot as throttle: 5 to 15 blocks/s, or up to 32 with the Turbo Engine.
- **Gyrocopter.** 4 seats. Hold space to climb and release to sink gently.
- **Buggy.** 2 seats and a luggage rack, for land only.
- **Speedboat.** Fast on water, and takes the Turbo Engine.
- **Hot-air balloon.** 6 seats, at a relaxed 7 blocks/s.
- **Floats.** The plane and the gyrocopter become seaplanes.
- **16 colors.** Put a dye in the vehicle screen. It is never used up.
- **Furnace fuel.** Coal, wood or a lava bucket fills the tank. Out of fuel, planes glide down.
- **Fits in one item.** Punch an empty vehicle to pick it up with cargo, fuel, color and parts inside.

<table>
  <tr>
    <td width="50%"><img src="docs/images/teco-teco.webp" alt="The Teco-teco biplane"></td>
    <td width="50%"><img src="docs/images/gyrocopter.webp" alt="The gyrocopter"></td>
  </tr>
  <tr>
    <td align="center"><sub>Teco-teco biplane</sub></td>
    <td align="center"><sub>Gyrocopter</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/buggy.webp" alt="The buggy"></td>
    <td width="50%"><img src="docs/images/speedboat.webp" alt="The speedboat"></td>
  </tr>
  <tr>
    <td align="center"><sub>Buggy</sub></td>
    <td align="center"><sub>Speedboat</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/balloon.webp" alt="The hot-air balloon"></td>
    <td width="50%"><img src="docs/images/hangar.webp" alt="The Assembly Hangar"></td>
  </tr>
  <tr>
    <td align="center"><sub>Hot-air balloon</sub></td>
    <td align="center"><sub>The Assembly Hangar</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/colors.webp" alt="Vehicles in several colors"></td>
    <td width="50%"><img src="docs/images/night.webp" alt="Vehicle lights at night"></td>
  </tr>
  <tr>
    <td align="center"><sub>16 colors</sub></td>
    <td align="center"><sub>Lights that blink at night</sub></td>
  </tr>
</table>

## Recipes

1. **Metal Sheets:** 1 iron block in the stonecutter gives 8.
2. **Assembly Hangar:** on a crafting table.
3. **Parts, then vehicles:** in the Hangar.

<table>
  <tr>
    <td width="50%"><img src="docs/images/recipes-1.webp" alt="Recipes, step 1"></td>
    <td width="50%"><img src="docs/images/recipes-2.webp" alt="Recipes, step 2"></td>
  </tr>
  <tr>
    <td align="center"><sub>Step 1</sub></td>
    <td align="center"><sub>Step 2</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/recipes-3.webp" alt="Recipes, step 3"></td>
    <td width="50%"><img src="docs/images/recipes-4.webp" alt="Recipes, step 4"></td>
  </tr>
  <tr>
    <td align="center"><sub>Step 3</sub></td>
    <td align="center"><sub>Step 4</sub></td>
  </tr>
</table>

## In-game guide

<img src="docs/images/guide.webp" alt="The guide book open, with tabs on the left and a page with pictures" width="100%">

Every player gets a guide book on the first join, in English or Brazilian Portuguese, following the language of the game. Lost it? Craft another one: a book + a Metal Sheet.

## Driving

- **Open the vehicle screen:** sneak and use the vehicle, or open your inventory while riding. There you find the chest, dye, floats, turbo and fuel.
- **Engine volume** for server admins: `/scriptevent aviao:som 0.5` (0 is silent, 1 is normal).

<img src="docs/images/fuel.webp" alt="The fuel tank on the vehicle screen" width="100%">

## Development

You need Node 22 or newer. The scripts that draw textures use Python 3 with Pillow.

```sh
npm test                  # no dependencies to install
bash tools/build.sh       # tests, then packs into dist/
```

The build makes `dist/wings-and-wheels-<version>.mcaddon`, to import in Minecraft, and `dist/wings-and-wheels-server.tgz`, with the two folders for a dedicated server.

### Redrawing the assets

```sh
python3 tools/gerar_aviao.py            # plane entities and items
python3 tools/gerar_veiculos_pack.py    # the other four vehicles
python3 tools/gerar_modelos.py          # models, paints, lights and animations
python3 tools/retrato.py                # item and pack icons
python3 tools/gerar_tela.py             # the vehicle screen
python3 tools/gerar_sons.py             # sounds; needs numpy, scipy and oggenc
```

### How it is made

- **Behavior pack** (`Aviaobe`): flight, fuel and the vehicle screen run on the Script API. The physics are plain functions in `scripts/lib`, covered by the tests.
- **Resource pack** (`Aviaore`): models, paints, sounds, texts and the guide.
- Entities, models, textures and sounds come out of the scripts in `tools`. Change the script, not the generated file.
- The guide window (`ui/server_form.json`) is shared by our four add-ons, so they open the right guide when installed together. Change it in all four or in none.
- Code comments are in Portuguese. Every text the player sees comes from the `.lang` files, in both languages.

## License

© 2026 Adriano Rodrigues. [All rights reserved](LICENSE): do not re-upload, or reuse the code, art or sounds, without written permission.

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
