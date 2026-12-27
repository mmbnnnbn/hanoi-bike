# Đạp Xe Hà Nội

**▶ Play: <https://mmbnnnbn.github.io/hanoi-bike/>** (phone or computer, nothing to install)

Ride a bicycle around Hanoi's Old Quarter and Hoàn Kiếm Lake in a web browser. The streets, house outlines, lake and most trees stand where they do in real life. Street sellers call out in Vietnamese as you pass, a map leads you to eighteen places, and after dark the night market opens.

![The food market on Hàng Bè](docs/ride.jpg)
![The night market](docs/night.jpg)

## Run it on your own computer

You need Python, and a browser from the last few years. In this folder:

```
python -m http.server 8130
```

Then open <http://localhost:8130>. Opening `index.html` by double-clicking does not work, because browsers block pages opened that way from loading the map file.

## Ride

| | Keyboard | Phone |
|---|---|---|
| Pedal | W or ↑ | Pedal |
| Steer | A, D or ←, → | ◀ ▶ |
| Brake, then reverse | S, ↓ or Space | Brake |
| Sprint | Shift | – |
| Bell | B | 🔔 |
| Back to the nearest street | R | ↺ |
| Big map | M, or click the small map | Tap the small map |
| Day or night | T | 🌙 |
| Sound on or off | N | 🔊 |

It gets dark by itself after four minutes of riding, and light again four minutes later. At night the market on Hàng Đào opens, and a red ! marks it on both maps.

There are eighteen places to find, among them the Turtle Tower, the red Thê Húc bridge (you can cross it) and the Ô Quan Chưởng gate (you can ride through it). Gold dots on the small map show where they are. Pick one on the big map and a red line shows the way there. Your browser remembers which ones you have found.

## How it works

1. **The map.** [OpenStreetMap](https://www.openstreetmap.org) is a free world map that anyone can edit. `tools/build_map.py` takes a saved extract of this one area, about 1.9 by 1.5 km, and boils 16,000 map items down to `data/hanoi.json` (1.4 MB): 11,475 buildings (300 of them guessed to fill gaps), 1,488 pieces of road, 963 trees and the lakes. It also adds guessed trees, yard walls and simple houses beyond the edge. The page only reads that file, so it never asks a public map server for anything.
2. **Which walls face a street.** The same script checks every wall. One that touches the next house stays plain. One that faces a street becomes a row of shops, and gets parked motorbikes if the pavement is wide enough.
3. **The 3D city.** The page pulls each outline up into a building with [three.js](https://threejs.org), a library for drawing 3D graphics in a browser through WebGL, the browser's link to the graphics card.
4. **Depth.** On street walls the shops are real rooms you can see into, windows sit 18 cm back in the wall, and shutters, balconies, window cages, air conditioners, signs and awnings are separate 3D parts that stick out and cast shadows. A second, weak blue light stands in for the sky, so walls facing different ways never look the same shade.
5. **Many houses, few pictures.** A *texture* is a picture stuck on a 3D surface. The shop rooms, windows and doors were built as 3D scenes in [Blender](https://www.blender.org), a free 3D program, and photographed from the front: 27 pictures in all. Signs are drawn by code. A *shader*, a small program that runs on the graphics card, repeats them along each wall, tints them with that house's colour and adds rain stains.
6. **What each shop sells.** The map lists 1,217 shops in this area. A house near one gets that kind of shop, with a general sign and never the real name. The rest follow what the street is known for: lanterns on Hàng Mã, herbs on Lãn Ông, silver on Hàng Bạc, beer on Tạ Hiện.
7. **People.** Nine people, two motorbikes, two cars, a cyclo and the king's statue were made in Blender. Their movements are stored as lists of point positions, which the graphics card plays back, so a hundred people cost little. Further away, simpler versions take over.
8. **Sound.** Recordings of real Hanoi streets play underneath. 23 Vietnamese lines come from the direction of whoever says them, with the words and an English translation in a bubble.
9. **Speed.** The city is cut into 150 m blocks, and blocks behind you are skipped. People, traffic, parked bikes and market stalls are also skipped when houses hide them. Repeated things such as trees and motorbikes are stored once and drawn many times, which is called *instancing*. If the frame rate drops, the page removes the soft shade in corners, simplifies the shadows, softens the picture, then draws small parts only close by. Phones and built-in graphics chips start with a lighter version.
10. **Not riding through walls.** The bicycle is a circle seen from above. When it overlaps a wall it is pushed back out, so you slide along. This is called *collision detection*. A grid of 8 m squares means only nearby walls are checked.
11. **Traffic.** Motorbikes, cars and cyclos follow the real street lines, pick a random way at each junction, keep right, and swerve when you are in front of them. Streets near you are always kept busy.
12. **Night.** Every material reads the same number, 0 by day and 1 at night. Windows, signs, stalls and landmarks then glow, and lamps get a soft pool of light painted on the ground, which costs far less than hundreds of real lights. On faster computers bright things also glow softly.

| File | What is in it |
|---|---|
| `js/world.js` | Walls, roads, places and collisions, with no graphics |
| `js/city.js` | Turns the map into 3D shapes |
| `js/textures.js` | House fronts, signs and road surfaces |
| `js/models.js` | Bicycle, trees, street furniture |
| `js/landmarks.js` | The famous places |
| `js/market.js` | Night market, food market, food carts and lamp glow |
| `js/life.js` | Birds, falling leaves and steam |
| `js/people.js` | People and motorbikes, and how they move |
| `js/traffic.js` | Where motorbikes and walkers go |
| `js/sound.js` | Street sound and voices |
| `js/map.js` | Small map, big map and the way to a place |
| `js/shade.js` | Soft shade in corners |
| `js/files.js` | Loads files, and tries again if one fails |
| `js/main.js` | Controls, camera, riding, screen display |

The Blender scripts that made the pictures and people are in `tools/art/`. You only need them to change the art: the results are already in `assets/`.

There is no build step. The folder is a plain static site, so it can be put on GitHub Pages as it is.

## Check it

```
node tests/check.mjs
```

This needs Node 22 or newer. It explores the city from the start point and confirms that all eighteen places can be reached, then rides into about 8,000 walls and confirms that none lets the bicycle through.

After changing anything in `js/`, `assets/` or `data/`, run `node tools/stamp.mjs` before publishing. It gives the new files new addresses, so nobody gets old and new files mixed. The check above reminds you.

To rebuild the map: `python tools/build_map.py` (needs numpy). Add `--download` to fetch fresh data first.

## Speed, as measured

On a laptop at 1280 × 720, standing in three busy places, by day and at night:

| Graphics chip | Average |
|---|---|
| NVIDIA RTX 3060 Laptop | 100 to 140 frames per second |
| Intel UHD (built in) | about 30 to 38 frames per second, with the lighter settings on |

The first visit downloads about 15 MB, and the city takes about 8 seconds to build.

On a laptop with two graphics chips the browser may choose the slower one. In Windows you can change that under Settings → System → Display → Graphics.

## What is real and what is not

- **Real, from the map:** street layout and names, building outlines, lakes, lawns, railway line, crossings, and the position of nearly all trees.
- **Partly real:** what the shops sell. 1,217 shops on the map decide it nearby, and the street's trade decides the rest.
- **Guessed:** most building heights (only about 1 in 70 has one on the map), road widths, all house colours and fronts, and the houses, trees and yard walls that fill gaps in the map.
- **Invented:** shop signs, which name trades and not real businesses, plus parked motorbikes, power poles, people, what they say, traffic, and every market stall. The market streets are the real ones.
- **Simplified:** the landmarks are my own simple models, not measured copies. Photos and street views online were looked at to see what they look like. Nothing was traced or copied, and none is used in the game.

## Limits

- The ground is flat, so flyovers, underpasses and the ramps to Chương Dương bridge are left out.
- The world stops at the edge of the area.
- Motorbikes ignore traffic lights and each other.
- Phone layout and touch were tested in a phone-sized browser window, not yet on a real phone.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/). `data/hanoi.json` and `tools/osm-extract.json.gz` come from it and stay under that licence. The credit on the page must stay visible.
- [three.js](https://threejs.org) r187, MIT licence, in `vendor/`.
- Voices: computer speech made with [Piper](https://github.com/OHF-Voice/piper1-gpl) and its `vi_VN-vais1000-medium` voice. That voice was trained on [VAIS-1000: a Vietnamese speech synthesis corpus](https://ieee-dataport.org/documents/vais-1000-vietnamese-speech-synthesis-corpus) and started from a voice trained on [Hi-Fi TTS](https://www.openslr.org/109/), both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Pitch and speed were changed to make different speakers.
- Street sound, all CC0 (free for any use) from Freesound: [Walking through Hanoi Old Town](https://freesound.org/s/842036/) by delfieldrecordings, [Traffic In Hanoi](https://freesound.org/s/854365/) by _Evile, [scooters pass by](https://freesound.org/s/450702/) by kyles.
- Surfaces, sky and some shop goods: [Poly Haven](https://polyhaven.com), CC0. Leaves: [ambientCG](https://ambientcg.com), CC0.
- Bodies, faces and clothes of the people: [MakeHuman](http://www.makehumancommunity.org), CC0, changed in Blender.
- Everything else is made by the code in this folder.
- The idea comes from [Bike Around NYC](https://bikearoundnyc.com) by Anmol Tukrel. None of its code or artwork is used here.
