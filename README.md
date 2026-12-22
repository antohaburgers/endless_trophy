# Endless Trophy — v0.3 · Forest expedition

An isometric off-road journey built around the v0.1 vehicle solver. Drive through a narrow, procedural forest corridor, take the branch you prefer, return along the route, or recover the vehicle from its last safe position. The original proving ground remains available from the pause menu.

[Play Endless Trophy](https://antohaburgers.github.io/endless_trophy/)

## Run

The live entry point, game modules, UI and PWA files are tracked as plain source. Restore the unchanged v0.2 engine, audio, physics and legacy tools before the first build, as in the existing Pages workflow. Parts contain raw compressed bytes despite the legacy extension.

```sh
cat source.parts/part-* | tar -xz
npm ci
npm run dev
```

Open the Vite URL in a desktop browser or iPhone Safari. On mobile, steer with the left stick and use the two buttons at the right. On desktop use **W/S** or the arrow keys to drive, **A/D** to steer, **Space** for the handbrake, **C** for the camera, **R** to recover, **P/Esc** for pause, and **F** for developer settings. In the pause menu, open the Physics Yard to return to the v0.1 test polygon.

## World and saving

The first journey streams five 25 × 40 m chunks around the vehicle. Chunk plans use a seed and global integer index, so scenery and route choices repeat when revisiting a section. Eight templates appear in a 10-chunk rhythm: forest road, glade, rocky ground, forest thicket, mud, hills, river crossing, and fork. Roughly 40% are calm, 40% moderate, and 20% hard; the two hard templates are separated. Roads and terrain share deterministic edge samples. Chunks outside the active window release their Rapier colliders and Three.js geometry.

Progress, seed, distance, position, orientation, recovery point, and graphics setting are saved locally. The physics yard does not replace the saved journey.

## Verification

```sh
npm run build
npm run worldtest
npm run pwatest
npm run simtest
node tools/height-test.mjs
node tools/journey-test.mjs
```

`worldtest` checks 244 deterministic chunk plans across four seeds, route passability, edge heights and road tangents, Rapier heightfield creation, rebase continuity, and collider cleanup. `pwatest` checks the generated standalone manifest and that every required offline asset appears in the build precache list. The inherited physics suite checks vehicle regressions; it does not prove a real-device frame rate.

## Physics baseline and provenance

The vehicle physics code is adapted from [Arz-Gev/offroad](https://github.com/Arz-Gev/offroad), upstream revision `3cd0f503d242a7eee6b571051b009749be8744d1` (2026-12-08). The upstream MIT license is retained in [LICENSE](LICENSE); dependency and asset scope are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [CREDITS.md](CREDITS.md). The runtime uses the donor vehicle solver, not the complete donor game loop. The working physics baseline is tagged `physics-lab-v0.1` locally.

The solver remains on its original 240 Hz step with the existing multi-ray tyre model, suspension, drivetrain, contact behavior, and vehicle parameters. The journey changes add streaming world colliders and attach wheel visuals under the body transform; they do not change the vehicle force calculations.

## Known limitations

- Terrain uses a compact low-poly heightfield and continuous vertex-coloured trails. The passability check is a conservative route clearance check, not a full vehicle simulation for each seed.
- The river uses the existing water surface tire coefficients and a simple bridge. There is no buoyancy, current force, or new mud deformation in this version.
- PWA cache generation and required-file coverage are checked in the build. Installation, offline restart, update handoff, and long-session memory have not been tested on a physical iPhone 13 Pro Max.
- No iPhone FPS result is claimed. Desktop simulation tests are not mobile performance measurements.
- The developer settings panel is retained from the lab; graphics quality has Auto/Light/High options. Full graphics, sound, and control settings are still limited.


## Release notes

The Cruiser body, wheels, trail effects, vegetation and app icon are original. Vehicle geometry uses Three.js RoundedBoxGeometry and BufferGeometryUtils (MIT). The world uses the existing seeded noise, Rapier and the original engine AudioWorklet. Touch ownership and release follow the pattern in DerevnyaRally controls.js. No third-party vehicle artwork is bundled.

The mobile breakpoint in v0.2 hid the input at 926 px. Controls now default to visible on all device types. Choose Settings to disable touch controls. Pause to accept a pending update. Saves use the existing journey v1 key. The build embeds the Pages commit SHA in both worker and shell.

The browser QA scenes can be generated with node tools/scenes.mjs. Each fixture is a journey v1 save for a disposable browser profile. Browser checks use Chromium with software WebGL. Physical iPhone Safari, installed iOS PWA and native GPU performance remain unmeasured.
