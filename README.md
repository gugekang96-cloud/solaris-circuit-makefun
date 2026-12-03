# Solaris Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/gugekang96-cloud/solaris-circuit-makefun/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/gugekang96-cloud/solaris-circuit-makefun/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Entry for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

A top-down grand prix racing game that runs entirely in the browser.
No dependencies, no network requests, no build step — open
`game/index.html` and race.

## What's in the game

- **4 circuits**, each a closed Catmull-Rom spline with its own biome:
  Costa Azzurra (coastal grand prix), Redrock Mesa (desert canyon),
  Alpine Pass (mountain hairpins) and Midnight Dockyard (floodlit night
  race with headlight cones).
- **4 machines** with distinct handling: the balanced Valkyrie GT-7, the
  high-top-speed Zephyr RS, the heavy Titan V10 and the drift-happy
  Kestrel Drift.
- **3 race formats**: Grand Prix (3 laps), Sprint (2 laps) and
  Endurance (5 laps), always against 5 AI rivals with individual skill,
  aggression and racing lines.
- **Arcade physics**: slip-angle cornering, hold-to-drift that charges
  the nitro tank, off-road slowdown, car-to-car contact, skid marks and
  drift smoke.
- **Broadcast-style HUD**: position tower with live gaps, lap and sector
  timing, minimap with car dots, speedometer with gear readout, nitro
  gauge, and a post-race classification with lap telemetry and cup
  points.
- **Synthesized audio**: engine note follows speed, countdown beeps and
  a finish jingle — all generated with WebAudio, zero audio files.
- **Menu attract mode**: an AI race runs behind the garage while you
  pick your circuit, machine and format.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive |
| Space | Drift (charges nitro) |
| Shift / E | Nitro |
| R | Reset to track |
| Esc | Pause |

## Layout

- `game/` — the game itself (`index.html`, `styles.css`, `src/*.js`)
- `main.ts` — entry point that assembles the submission dossier
- `vendor/makefun-game.ts` — shared make.fun game helpers
- `screenshots/` — captures from real races

MIT licensed. See `LICENSE`.
