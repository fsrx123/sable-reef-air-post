# sable-reef-air-post

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/fsrx123/sable-reef-air-post/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/fsrx123/sable-reef-air-post/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Sable Reef Air Post** — dawn mail, medicine and mercy over a black-sand reef archipelago. A complete offline browser flight game: chase and cockpit views over islands, salt pans, lighthouse strips and a smoking caldera, with a lit six-dial instrument panel, altitude/speed/heading HUD, brass rings and runways ahead.

- **12 sorties** — ring runs, mail drops, a short black-sand strip, lighthouse circuit, salt-pan medevac, storm-front ferry, fire-spotting, heavy lift, crosswind exam, caldera rim rings, bingo-fuel, and the Postmaster's Round.
- **4 aircraft** — mail plane, lagoon floatplane, fast twin courier, heavy cargo lifter, each with its own cruise, stall, climb, tank and burn.
- **18 refits** — tundra tyres, ferry tank, lean-mixture kit, Fowler flaps, storm gyro and more; every one changes real flight numbers.
- **20 feats**, a career file in localStorage, graded landings (S/A/B/C/D from sink, centreline and speed), a flight-recorder debrief under WHAT HAPPENED, fuel burn with bingo warnings, per-surface damage (engine/wing/gear/hull), crosswind drift, storm fronts with rain and turbulence, stall behaviour, minimap, and engine/wind audio from raw WebAudio oscillators. No network, no external assets, fonts or libraries — pure canvas 2D.

## Controls

- W/S throttle · Shift/Ctrl fine throttle
- Arrow keys or A/D pitch & roll · mouse steers too
- Space flaps/brake · G gear · C camera (chase/cockpit)
- B drop mail bundle · P pause · R restart · M mute
- Hangar: ↑↓ choose sortie · 1–4 aircraft · F refits · T feats · Enter fly

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in desktop Chrome
```

Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.
