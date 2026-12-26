# Endless Trophy

[Режимы игры](https://antohaburgers.github.io/endless_trophy/?modes=1) · [Полярная ночь](https://antohaburgers.github.io/endless_trophy/?mode=polar) · [Как устроен зимник](docs/PolarNight.md)

«Режимы игры» доступны на стартовом экране, в паузе и в настройках. По умолчанию открывается Extreme Terrain с прежним сохранением. Затем запоминается последний выбранный маршрут. У шести путешествий отдельные сохранения на устройстве и общий гараж. Сохранения с другого домена браузер не переносит.

Для прямых ссылок используйте `?mode=technical`, `polar`, `classic`, `legacy`, `natural` или `explore`. Ссылки `?world=classic&seed=76` и другие тесты с фиксированным сидом используют отдельные слоты. После сборки выполните `node tools/modes-test.mjs` для проверки сохранений и состава офлайн-версии.

[Играть](https://antohaburgers.github.io/endless_trophy/) · [Тест с фиксированным сидом](https://antohaburgers.github.io/endless_trophy/?world=technical&seed=76)

## v0.13 · Extreme Terrain

[Лаборатория препятствий](https://antohaburgers.github.io/endless_trophy/?obstacle=mud&grade=4&seed=76) · [Результаты испытаний](docs/ExtremeTerrain.md)

В путешествии коридор шириной 100 м. Сетка у дороги сохраняет шаг 0,5 м, боковые полосы используют более редкую сетку. При переходе со старого генератора сохраняются сид, рекорд, статистика и сборка. Машина переносится на спокойный отрезок той же 300-метровой главы. Старые колеи сбрасываются. Резервная копия сохраняется в localStorage при наличии места.

В разделе «Режимы игры» выберите «Лаборатория препятствий», тип, сложность и сид, затем настройте машину в гараже. «Старт» возвращает машину и восстанавливает грунт. «Обзор» открывает камеру над участком. Перетаскивайте кадр и меняйте высоту, поворот и наклон кнопками. «Данные» показывают состояние каждого колеса. Лаборатория не перезаписывает путешествие, но использует общий гараж.

[Архитектура, замеры и проверка на iPhone](docs/NaturalWorld.md)

[Рельеф, 13 скриншотов, сравнительные заезды и ограничения](docs/WildTerrain.md)

[Технический гараж, Engine Lab, лебёдка, испытания и ограничения](docs/Engineering.md)

[Камера, управление, скриншоты и испытания](docs/Camera.md)

[Гараж, физические параметры, скриншоты и испытания](docs/Garage.md)

An off-road journey built around the v0.1 vehicle solver. The main journey follows a 100 m forest corridor with softer terrain, a continuous winding track, and a repeating rhythm of moderate challenges, harder passages, and rest sections. Each seeded chapter reshuffles the challenges, while the river fords stay short and shallow. The open-world roads and flag hunt are not part of the main journey. The original proving ground remains available from the pause menu.

[Play Endless Trophy](https://antohaburgers.github.io/endless_trophy/)

## Run

The live entry point, game modules, UI and PWA files are tracked as plain source. Restore the archived dependency modules and legacy tools before the first build, as in the existing Pages workflow. Parts contain raw compressed bytes despite the legacy extension.

```sh
cat source.parts/part-* | tar -xz
npm ci
npm run dev
```

Open the Vite URL in a desktop browser or iPhone Safari. On mobile, drag horizontally in the lower left to steer, swipe elsewhere on the scene to orbit, pinch to zoom and slide up the right pedal for throttle and use the round button to brake or reverse. On desktop use **W/S** or the arrow keys to drive, **A/D** to steer, **Space** for the handbrake, **C** to switch Classic and Isometric, **V** to center, drag and scroll to orbit and zoom, **R** to recover, **P/Esc** for pause, and **F** for developer settings. In the pause menu, open the Physics Yard to return to the v0.1 test polygon.

## Soft Terrain

Choose **Пауза → Качество физики**. The 9 / 21 / 39 / 63 settings cast 3 rows across the tyre. The 39-ray preset is the default. Legacy runs the original integration, stops digging and keeps existing tracks. The 9-ray mode samples ±36° with extra radial reach, while the others span ±80°. Graphics adaptation never changes this choice. Raw data for the original vehicle are in legacy.json.

The square-law pedal gives 25% throttle at half travel. Change the exponent in Settings. The mixer applies master gain to both the vehicle and the separate player. The proving ground zone selector includes 40 repeatable comparison lanes.

Soft surfaces use a sparse 12.5 cm lattice, sampled for plastic flow at 20 Hz. Each modified 2.5 m tile shares geometry between Three.js and Rapier. Tyres, axle parts and hull meet the same mesh. The load per footprint, tyre width, sink limit and tread slip drive a simplified pressure / sinkage and shear law inspired by [Chrono SCM](https://api.projectchrono.org/vehicle_terrain.html). This game approximation has no calibrated soil data or bulk volume conservation. Only the active region retains full detail. A save keeps at most 8 chunks with up to 6000 changed nodes each.

## World and saving

In the legacy generator, five 50 × 60 m terrain meshes share their surface with Rapier. Seeded section plans combine washouts, bogs, logging tracks, flowing rivers, meadows, slopes and linked mountain passes. Start a journey to configure the vehicle, rotate it by dragging and inspect the rims. Shift range or toggle LOCK at walking speed with low wheel slip. The pause menu includes statistics and a proving ground which does not replace the saved journey.

When continuing a save from a different world generator, Classic+ backs it up and restarts the vehicle on the current section approach. Seed, vehicle, drive settings, distance records and cumulative stats carry over; old-world coordinates and individual ruts do not. The test yard and isolated Route Lab are unchanged. Add licensed MP3 files to public/music/ and rebuild. The build reads ID3 metadata and produces tracks.json. The player in Pause loads selected songs on demand.

## Verification

```sh
npm run build
npm run worldtest
npm run pwatest
npm run simtest
node tools/height-test.mjs
node tools/journey-test.mjs
node tools/rig04.mjs
node tools/rut-test.mjs
node tools/soft-test.mjs
node tools/soft-test.mjs yard
node tools/replay.mjs
```

`worldtest` checks 400 deterministic chunk plans across five seeds, route passability, edge heights and road tangents, Rapier terrain mesh creation, rebase continuity, and collider cleanup. `pwatest` checks the generated standalone manifest and that every required offline asset appears in the build precache list. The inherited physics suite checks vehicle regressions; it does not prove a real-device frame rate.

## Physics baseline and provenance

The vehicle physics code is adapted from [Arz-Gev/offroad](https://github.com/Arz-Gev/offroad), upstream revision `3cd0f503d242a7eee6b571051b009749be8744d1` (2026-12-08). The upstream MIT license is retained in [LICENSE](LICENSE); dependency and asset scope are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [CREDITS.md](CREDITS.md). The runtime uses the donor vehicle solver, not the complete donor game loop. The working physics baseline is tagged `physics-lab-v0.1` locally.

The donor solver runs at 240 Hz with four substeps. SoftVehicle extends its contact fan and reuses its pressure model, force integration, suspension and drivetrain. A GPU vertex correction flattens the loaded tread.

## Known limitations

- Terrain uses a compact low-poly heightfield and continuous vertex-coloured trails. The passability check is a conservative route clearance check, not a full vehicle simulation for each seed.
- The river uses the existing water surface tire coefficients and multiple fords. There is no buoyancy or current force in this version.
- PWA cache generation and required-file coverage are checked in the build. Installation, offline restart, update handoff, and long-session memory have not been tested on a physical iPhone 13 Pro Max.
- No iPhone FPS result is claimed. Desktop simulation tests are not mobile performance measurements.
- The developer settings panel is retained from the lab; graphics quality has Auto/Light/High options. Full graphics, sound, and control settings are still limited.


## Release notes

The Cruiser body, wheels, trail effects, vegetation and app icon are original. Vehicle geometry uses Three.js RoundedBoxGeometry and BufferGeometryUtils (MIT). The world uses the existing seeded noise, Rapier and the original engine AudioWorklet. Touch ownership and release follow the pattern in DerevnyaRally controls.js. No third-party vehicle artwork is bundled.

The mobile breakpoint in v0.2 hid the input at 926 px. Controls now default to visible on all device types. Choose Settings to disable touch controls. Pause to accept a pending update. Saves use the existing journey v1 key. The build embeds the Pages commit SHA in both worker and shell.

The browser QA scenes can be generated with node tools/scenes.mjs. Each fixture is a journey v1 save for a disposable browser profile. Browser checks use Chromium with software WebGL. Physical iPhone Safari, installed iOS PWA and native GPU performance remain unmeasured.

Classic+ regression: after restoring the source archive and installing dependencies, run `node tools/classic-plus-test.mjs` for chunk seams, water, save migration and a Rapier contact check.

## v0.12 · Technical Journey

The main journey uses a 50 m corridor. Each independent seeded 300 m chapter
gets a distance budget of 75 m calm, 90 m light, 90 m technical and 45 m
combined. The existing 60 m world streamer continues to own the live chunks.
Classic+ is still available for comparison with `?world=classic&seed=76`.
Rest, climbing and obstacles remain part of the track rather than the test yard.
The wrench button opens the original garage at low speed without reloading the
world. It keeps existing terrain, deformable soil and recovery equipment.
In-field presets for a different vehicle are rejected; changing vehicles still
requires the main garage. In soft soil the garage never lifts the body out of
its rut to make a geometric change fit.

Tests: `npm run build`, `npm run pwatest`,
`node tools/classic-plus-test.mjs`, `node tools/field-garage-test.mjs`, and
`node tools/technical-journey-test.mjs` (JSON output: 10 seeds × 10 km,
metres by category, counts, slopes and anomaly flags). The terrain audit is a
sampled geometry check, not a 100 km drive or a device FPS benchmark.

[Recorded 10-seed route audit](docs/technical-journey-audit.json).
