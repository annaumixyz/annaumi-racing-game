# Ember Apex GP — Sunset Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/annaumixyz/annaumi-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/annaumixyz/annaumi-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D arcade racer built for make.fun's **Make the best racing game** bounty. Three laps around Sunset Circuit, four cars on the grid, 120 Hz physics, synthesized sound, and a HUD with a minimap — one look at the track tells you where the corners are, one look at the screen tells you where you stand.

## Play it

No build step, no dependencies beyond Node 22. Serve the `game/` folder and open it in a desktop browser:

```sh
node serve.ts
```

Then play at <http://localhost:8080> (or pass `--port <number>` for a different port). `serve.ts` is a tiny static server from the Node standard library only — it refuses any path outside `game/`. You can also point any static file server at `game/` and open `game/index.html` directly.

## Controls

- **Arrows / WASD** — drive
- **Space** — handbrake
- **P** — pause · **R** — restart · **M** — mute · **Enter** — confirm

## What's inside

- `main.ts` — entrypoint: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `buildDossier`
- `game/` — the game itself, plain static files, no network calls: `index.html` plus `src/` (`track.js`, `cars.js`, `render.js`, `input.js`, `audio.js`, `config.js`, `random.js`, `shots.js`, `main.js`)
- `screenshots/` — four screenshots of the game running: start, corner, straight, finish
- `vendor/makefun-game.ts` — make.fun's dossier library, vendored and unchanged
- `serve.ts` — local static server for playtesting

The track is drawn on a 1280x720 canvas. Each car has its own handling, the lap counter and speed readout sit in the HUD, and the finish line is the only thing that matters once the lights go out.
