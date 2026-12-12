# Tampa Bay Rally // Turbo

A complete original arcade racing game for the web, built with Three.js
(r166.1, vendored locally). One continuous clockwise lap of the Tampa Bay
loop — Sunshine Skyway, St. Petersburg, the Howard Frankland Bridge,
Downtown Tampa and Malfunction Junction, I-4 east through Ybor and the
fairgrounds, I-75 south, and the Manatee return to the same start/finish
line — against seven AI rivals, with slipstream, nitro, an attract screen,
countdown, pause, results and instant restart.

## Run it

The game uses ES modules, so it must be served over HTTP (opening
`index.html` from `file://` will not work; a visible error explains this).

From the `imgur-to-game` folder:

```
powershell -ExecutionPolicy Bypass -File games\tampa-rally-turbo\serve.ps1
```

then open <http://localhost:8765/games/tampa-rally-turbo/index.html>.
Any static file server works (the arcade index at
<http://localhost:8765/index.html> launches it too, and GitHub Pages
serves it as-is). No build step, no dependencies to install, no API keys.

## Controls

| Key | Action |
| --- | --- |
| Enter / START RACE | start the race |
| W / Up | throttle |
| S / Down | brake |
| A D / Left Right | steer |
| Space | nitro (recharges faster while drafting) |
| C | camera (low chase / high wide) |
| P | pause / resume (also pauses on tab focus loss) |
| R | instant restart |
| B | music on/off |
| M | mute all |
| F / button | fullscreen |

## Tests

* `test.html` — headless route-integrity tests (lap closure, Howard
  Frankland collinearity and levelness, Skyway height profile, exit
  resolution, sampling, and world handedness). Open it in a browser or
  run headless Chrome. **Result: 22/22 PASS** — 25.41 km lap closing to
  within 7 mm, HF centreline collinear with its endpoints to 4 mm and
  perfectly level, constant tangent (0.00000° drift), crest 64.00 m,
  base 9.00 m, 4.78% average climb grade; driver's right vector points
  screen-right and designed right/left arcs curve right/left.
* `race-test.html?headless=1` — automated full-race simulation driver:
  starts the race, holds throttle, steers a curvature-aware racing line,
  burst-boosts on straights, checks pause/resume, completes the lap and
  verifies the finish and restart. **Result: PASS** — full lifecycle in
  headless Chrome 159 (SwiftShader): attract → countdown → race → all 13
  districts → pause/resume at 7.6 km → finish **P2 in 4:59, 1.9 s behind
  the winning AI** (another run took **P1 in 4:51**; a sloppily-driven
  run finished **P8 in 5:34**, proving losses are possible too) →
  restart → second race runs. 244–248 mph boost peaks.
* `png-check.html` + a headless screenshot — verifies the rendered
  attract frame is a real scene, not a blank canvas (216 distinct
  colours, luminance sd 65 at 1280×720).
* `register-tbr.ps1` — the one-time script that spliced the registry
  entry (with the verbatim prompt) into the root `games.js`.

Visual/feel checks (camera framing of each landmark, sign legibility at
speed, audio) could not be fully performed in this environment: the
headless browser has no display and no audio output, so those were
verified by construction and code review only. No screenshots, benchmark
numbers or tests were invented.

## Known approximations (disclosed per the design brief)

* **Length**: the playable lap is **25.41 km** (reference 25.67 km).
  Ordinary highway mileage is compressed; the bridges, the district
  order and the bearings are preserved. A clean winning lap runs about
  4:50 in simulation, against the 4:40 reference; normal top speed is
  ~192 mph with ~250 mph on boost.
* **Skyway**: approach deck ~9 m, crest 64 m, average grade 4.8% (peak
  under the 5–6% target), pylons 131 m above water spaced 366 m, single
  plane of golden stays on the LEFT (median) side, separate empty
  parallel deck on the right. Navigation clearance under the crest is
  ~58 m to the deck soffit; the ship's funnels stay well below it.
* **Howard Frankland**: one 3.2 km straight segment, constant heading,
  level at 8 m — verified collinear with its endpoints to within 4 mm.
* **Geography**: the exit 228 turn onto the I-275 "north" return leg is
  staged as a westward ramp back toward the water (the brief's route is
  a creative compression, not a survey). The Truist view corridor is
  placed on the right of the downtown straight. Sign tables follow the
  brief's ordered FDOT checklists; opposite-direction ramps are excluded.
* **Ship timing**: the cruise ship crosses the channel on a fixed
  210 s cycle, timed so a driver at race pace meets it on the Skyway
  approach; it moves independently of player speed.
* **Coordinate convention**: the 3D world is right-handed with +y up and
  +z north (so rendered −x is east). Landmark sides, exit sides, steering
  and the Skyway cable plane all follow the driver's actual left/right;
  the loop reads clockwise from above. The minimap is drawn as a true
  north-up / east-right map.
* **Not included**: touch controls, post-processing bloom (speed
  feedback is done with FOV, streaks of exhaust flame and audio instead).
  Performance targets 60 fps at 1080p on a modern desktop with the pixel
  ratio capped at 1.75 and bounded shadow ranges.