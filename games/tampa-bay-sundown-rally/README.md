# Tampa Bay Sundown Rally

One 25.4 km lap of the real Tampa Bay interstate loop: I-275 north over the Sunshine Skyway and Howard Frankland, I-4 east
through Ybor and the fairgrounds, I-75 south through Brandon, Riverview and Ruskin, then I-275 back to the Skyway tolls.
The sun sets as you drive. Open `index.html`; there is no build step and it runs from disk.

## Controls

W/S or Up/Down gas and brake, A/D or Left/Right steer, Space nitro, C camera, P or Esc pause, R restart, B music, M mute,
G graphics quality, F fullscreen. On the title screen, Left/Right picks a car and Up/Down the difficulty. Gamepads and touch are supported.

## Graphics quality

**High** is everything. **Lite** is for integrated GPUs: no bloom, reflections only on cars and metal, no clearcoat or headlight
spotlight, simpler water, smaller shadow maps, fewer plants (without shadows) and a lower render resolution. The default is chosen from the detected
GPU; press G (or use the title or pause menu) to switch at any time. The choice is saved.

## What is real

- **Route:** traced through OpenStreetMap's motorway graph (about 136 km), including lane counts, median widths, elevated
  sections, crossing roads and river crossings. `tools/` holds the scripts that produce `data.js`.
- **Exits:** numbers, order and direction follow FDOT's exit tables. Left exits are left exits, southbound 240B comes before
  240A, and the I-275 roadways swap sides at Exit 17.
- **Howard Frankland:** a straight line, on the 1991 span with the 2025 bridge to the left, as traffic has run since July 2025.
- **Skyway:** 366 m main span, 131 m pylons, 58 m clearance, one median plane of 84 yellow stays.
- **Coastline and skylines:** OSM coastline; building footprints and heights for downtown Tampa, St. Petersburg and Westshore.

## Approximations

- Distances are compressed about 5.3:1, less so around the Skyway, Howard Frankland, both downtowns and the I-75 interchanges.
- Decks are wider and curves smoother than reality so eight cars can race. The Skyway peaks at a 6% grade (real: about 4%).
- Truist Place is enlarged and SkyPoint and Element sit about a block over, so the pyramid stays visible from I-275.
- Landmarks far from the road (TPA, Raymond James, Busch Gardens, Big Bend) are pulled closer. Interchange flyovers, houses,
  trees and smaller landmarks are modelled by hand or generated, not surveyed.
- The lightning-bolt pyramid is an original motif. Drivers, cars and billboards are fictional.

## Credits

Map data (c) OpenStreetMap contributors, ODbL 1.0. Three.js r188 (MIT). Overpass, Saira Extra Condensed and Barlow Condensed
(SIL OFL 1.1). Licences are in `vendor/`. All models, textures, sound and music are generated in code.
