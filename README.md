# SOLARIS CIRCUIT

Top-down HTML5 Grand Prix arcade-sim racing game built with zero external dependencies and zero network requests.

## Highlights

- **4 Original Catmull-Rom Circuits & Biomes**: Costa Azzurra (coastal Riviera GP), Redrock Mesa (canyon sunset bowl), Alpine Pass (mountain switchbacks), and Midnight Dockyard (floodlit harbor night race with volumetric headlights).
- **4 Distinct Machines & 3 Modes**: Grand Prix 4-track Cup vs 5 AI rivals, Single Race pack battle, and solo Time Trial with golden ghost-lap recording and playback.
- **Tactile Motorsport Physics**: 2D slip-angle cornering, 3-tier drift charge turbo boost (Amber / Cyan / Solar sparks), slipstream drafting behind rivals, apex-clipping nitro bonus, and ordered anti-cheat checkpoint lap timing.
- **Procedural Web Audio & Broadcast HUD**: Zero-asset synthesized engine RPM, gear shifts, tire screech, nitro rush, countdown chimes, live sector splits, minimap, analog-digital KM/H tachometer, and post-race telemetry podium.

## Controls

- **Drive / Brake**: `W A S D` or `Arrow Keys`
- **Drift Boost Charge**: Hold `Space` in corners, release for turbo surge
- **Nitro Overdrive**: `Shift` or `E`
- **Mouse Steering Toggle**: `V` (left-click accelerates when enabled)
- **Camera / Audio / Pause / Restart**: `C` / `M` / `P` or `Esc` / `R`

## Local Play

Open `game/index.html` directly in desktop Chrome, or serve `game/` via any local static HTTP server.

## Architecture

- `game/index.html`, `game/styles.css` — Layout, HUD panels, garage & podium UI
- `game/src/config.js` — Vehicle specifications, rival profiles, race constants
- `game/src/circuits.js` — Closed Catmull-Rom splines, curvature/braking profiles, biome props
- `game/src/physics.js` — Slip-angle dynamics, drift tiers, drafting, collisions, checkpoints
- `game/src/ai.js` — Rival racing-line overtaking AI & Time Trial ghost recorder/interpolator
- `game/src/particles.js` — Persistent skidmarks, drift smoke, sparks, exhaust flames, confetti
- `game/src/feel.js` — Lookahead camera, dynamic speed zoom, screen shake, action callouts
- `game/src/audio.js` — Procedural Web Audio engine, tire, nitro, and race-event synth
- `game/src/renderer.js` — Pre-baked biome track layer, sculpted cars, overhead gantry, night lights
- `game/src/hud.js` — Tachometer canvas, minimap canvas, standings, garage & finish telemetry
- `game/src/game.js` — Fixed-timestep loop, input bindings, attract mode, localStorage records
