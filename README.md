# Ember Ridge Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/alfian-triadi/racing-game-20261202/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/alfian-triadi/racing-game-20261202/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A top-down arcade racer built for the [make.fun "Make the best racing game" bounty](https://make.fun/c/best-racing-game-20261202-2000). Three laps around the Ember Ridge loop against three rivals — Vera, Kiko and Dax — with a countdown start, lap counter, live speed readout, drift and off-track slowdowns, and a finish table.

## Play it

Open `game/index.html` in a desktop browser (or serve `game/` with any static server, e.g. `node serve.ts` then http://localhost:8080). No network requests, no build step.

- **Arrow keys / WASD** — drive (up accelerates, down brakes/reverses, left/right steer)
- **Enter** — start from the title screen
- **R** — restart the race
- **P** — pause
- **M** — mute the synthesised engine sound

## How it is built

Plain static files under `game/`, no libraries:

- `game/src/config.js` — track shape, cars, race rules
- `game/src/track.js` — the ridge loop: a closed Catmull-Rom spline with gates
- `game/src/physics.js` — arcade car handling with drift and edge scrape
- `game/src/ai.js` — the three rival drivers
- `game/src/race.js` — countdown, laps, positions, timing, finish table
- `game/src/render.js` — canvas drawing: track, cars, HUD, minimap, screens
- `game/src/audio.js` — synthesised engine, beeps and chimes (WebAudio, no files)
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot poses (`?shot=start|play|chase|end`)
- `game/src/main.js` — bootstrap and game loop

`main.ts` (Node 22, standard library only) hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
