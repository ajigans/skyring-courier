# Skyring Courier

A complete, original flight game for the make.fun bounty
`best-flight-game-20261219-1200` ("Make the best flight game", $100 for 50 places).

You fly the island mail plane. Eight golden rings are lit over the island —
take off from the runway, thread every ring in order, and get the letters
delivered before lunch.

- **Real take-off and landing**: roll down the strip, pull up at speed,
  touch down gently on the runway — or don't, and walk home.
- **Arcade flight model**: pitch, banked turns, throttle, stall sink and a
  stall warning, gentle ground steering.
- **A recognisable island**: heightfield terrain with sea, shallows, sand,
  meadows, forest and snowy summits, palm trees, houses, a harbour
  lighthouse, a terminal with lit runway edge lights, and drifting clouds.
- **Chase view with lit instruments**: altitude, airspeed and heading on the
  HUD and on round gauges, attitude ball, vertical-speed indicator, throttle
  quadrant, stall/gear/ring warning lamps.
- **A course with stakes**: 8 rings in order (Climb-out to Home straight),
  centre-of-ring scoring, split times, a time bonus, a saved best score,
  title, delivery-complete and crash screens, and instant restart.
- **No assets, no network**: every pixel is canvas paths, every sound is a
  tiny WebAudio synth (engine hum follows the throttle, ring chimes rise in
  pitch). Static files only.

## Play

Static files, no build step. Serve the folder and open the game:

```sh
node serve.ts          # then open http://localhost:8080
```

or open `game/index.html` through any static HTTP server in desktop Chrome.

**Keyboard:** `Shift`/`E` throttle up, `Ctrl`/`Q` throttle down, `W`/`S`
pitch (S pulls up, like a stick), `A`/`D` bank, arrows work too, `R`
restart, `Enter` start.
**Mouse:** move to steer (offset from centre banks and pitches), wheel
nudges the throttle, click to start.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/world.js` — island heightfield, runway, ring course, props, clouds
- `game/src/flight.js` — flight model: take-off, stall, rings, landing, crash
- `game/src/render.js` — projected terrain, plane, rings, instruments, HUD
- `game/src/audio.js` — WebAudio engine hum, chimes, fanfare
- `game/src/main.js` — input, fixed-step loop, screens, screenshot scenes
  (`?shot=title|takeoff|ring|done`)
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ajigans/skyring-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ajigans/skyring-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Bounty page: https://make.fun/bounty/best-flight-game-20261219-1200
