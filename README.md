# skyrunner-flight-20261127

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/orma-orca/skyrunner-flight-20261127/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/orma-orca/skyrunner-flight-20261127/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Skyrunner: Island Sorties** is a flight game for one small propeller plane, played with keyboard and mouse in a desktop browser. It is made of plain static files under `game/` (three.js is vendored as `game/vendor/three.module.min.js`; everything else, including the sounds, is written for this game). No build step and no network.

- Three sorties: **Harbor Circuit** (take off, five rings, land back), **Island Courier** (half a tank, a short mountain strip across the strait) and **Canyon Run** (a valley of rings ending on Cliff Strip).
- A real stall, thrust that fades with speed, wind, fuel burn, engine damage from hard landings and overspeed, and touchdowns that are judged: smooth, firm, hard, rough field or crash.
- Chase view and cockpit view with lit dials; HUD with horizon ladder, heading, speed and altitude tapes, vertical speed, throttle, fuel and damage bars, a marker on the next ring or runway, and landing guidance.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

Controls: `W`/`S` or arrows to push/pull, `A`/`D` to roll, `Q`/`E` rudder, `Shift`/`Ctrl` or mouse wheel for throttle, `Space` brakes, `C` camera, click or `V` for mouse flying, `P` pause, `R` restart, `M` missions, `H` help.

Checks that run without a browser: `node tools/flight-check.mjs` (takeoff and climb) and `node tools/autopilot-check.mjs 0` (a scripted pilot flies mission 1). `node tools/shoot.mjs` retakes the screenshots with headless Edge or Chrome.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
