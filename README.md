# Đạp Xe Hà Nội

**▶ Play: <https://mmbnnnbn.github.io/hanoi-bike/>** (phone or computer, nothing to install)

Ride a bicycle around Hanoi's Old Quarter and Hoàn Kiếm Lake in a web browser. The streets, house outlines, lake and most trees stand where they do in real life.

![Riding towards St Joseph's Cathedral](docs/ride.jpg)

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

There are nine places to find, among them the Turtle Tower, the red Thê Húc bridge (you can cross it) and the Ô Quan Chưởng gate (you can ride through it). Gold dots on the small map show the way. Your browser remembers which ones you have found.

## How it works

1. **The map.** [OpenStreetMap](https://www.openstreetmap.org) is a free world map that anyone can edit. `tools/build_map.py` takes a saved extract of this one area, about 1.9 by 1.5 km, and boils 16,000 map items down to `data/hanoi.json` (1 MB): 11,179 building outlines, 1,488 pieces of road, 963 trees and the lakes. The page only reads that file, so it never asks a public map server for anything.
2. **Which walls face a street.** The same script checks every wall. One that touches the next house stays plain. One that faces a street becomes a row of shops, and gets parked motorbikes if the pavement is wide enough.
3. **The 3D city.** The page pulls each outline up into a building with [three.js](https://threejs.org), a library for drawing 3D graphics in a browser through WebGL, the browser's link to the graphics card.
4. **Depth.** On street walls the shops are real rooms you can see into, and shutters, balconies, window cages, air conditioners, signs and awnings are separate 3D parts that stick out and cast shadows. A second, weak blue light stands in for the sky, so walls facing different ways never look the same shade.
5. **Many houses, few pictures.** A *texture* is a picture stuck on a 3D surface. There are 39 here, all drawn by code in `js/textures.js`: shutters, shop fronts, signs and so on. A *shader*, a small program that runs on the graphics card, repeats them along each wall and tints them with that house's colour.
6. **Speed.** The city is cut into 150 m blocks, and blocks you cannot see are skipped. Repeated things such as trees and motorbikes are stored once and drawn many times, which is called *instancing*. If the frame rate drops, the page simplifies the shadows, then softens the picture, then draws small parts only close by. Phones get fewer small parts from the start.
7. **Not riding through walls.** The bicycle is a circle seen from above. When it overlaps a wall it is pushed back out, so you slide along. This is called *collision detection*. A grid of 8 m squares means only nearby walls are checked.
8. **Traffic.** Motorbikes follow the real street lines, pick a random way at each junction, keep right, and swerve when you are in front of them.

| File | What is in it |
|---|---|
| `js/world.js` | Walls, roads, places and collisions, with no graphics |
| `js/city.js` | Turns the map into 3D shapes |
| `js/textures.js` | House fronts, signs and road surfaces |
| `js/models.js` | Bicycle, motorbikes, trees, landmarks |
| `js/traffic.js` | Moving motorbikes |
| `js/main.js` | Controls, camera, riding, screen display |

There is no build step. The folder is a plain static site, so it can be put on GitHub Pages as it is.

## Check it

```
node tests/check.mjs
```

This needs Node 22 or newer. It explores the city from the start point and confirms that all nine places can be reached, then rides into about 8,000 walls and confirms that none lets the bicycle through.

To rebuild the map: `python tools/build_map.py` (needs numpy). Add `--download` to fetch fresh data first.

## Speed, as measured

On a laptop at 1280 × 720, sprinting down Hàng Đào, with other programs open:

| Graphics chip | Average |
|---|---|
| NVIDIA RTX 3060 Laptop | 144 frames per second, the most the screen can show |
| Intel UHD (built in) | 36 to 46 frames per second, with the lighter settings on |

It takes about 4 seconds to build the city after the files have arrived.

On a laptop with two graphics chips the browser may choose the slower one. In Windows you can change that under Settings → System → Display → Graphics.

## What is real and what is not

- **Real, from the map:** street layout and names, building outlines, lakes, lawns, railway line, crossings, and the position of nearly all trees.
- **Guessed:** most building heights (only about 1 in 70 has one on the map), road widths, and all house colours and fronts.
- **Invented:** shop signs, which name trades and not real businesses, plus parked motorbikes, power poles, people and traffic.
- **Simplified:** the landmarks are my own simple models, not measured copies.

## Limits

- The ground is flat, so flyovers, underpasses and the ramps to Chương Dương bridge are left out.
- The world stops at the edge of the area.
- People sit or stand still, there are no cars, and it is always the same sunny afternoon.
- Motorbikes ignore traffic lights and each other.
- Phone layout and touch were tested in a phone-sized browser window, not yet on a real phone.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/). `data/hanoi.json` and `tools/osm-extract.json.gz` come from it and stay under that licence. The credit on the page must stay visible.
- [three.js](https://threejs.org) r187, MIT licence, in `vendor/`.
- All models, pictures and sounds are made by the code in this folder.
- The idea comes from [Bike Around NYC](https://bikearoundnyc.com) by Anmol Tukrel. None of its code or artwork is used here.
