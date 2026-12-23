# Third-party notices

## Offroad Sandbox vehicle physics

Adapted from [Arz-Gev/offroad](https://github.com/Arz-Gev/offroad), revision `3cd0f503d242a7eee6b571051b009749be8744d1`. The upstream source code is under MIT; the complete license text is retained in [LICENSE](LICENSE). The compact runtime uses the donor's Vehicle, tire, suspension, drivetrain, gear, tyre-room and car-parameter modules. It preserves the donor's existing physics test suite. Vehicle body and ground test-yard visuals in Endless Trophy are new simple geometry. The upstream CREDITS file remains for assets present in this checkout; its asset terms are separate from MIT.

## Runtime dependencies

- [`three` 0.186.x](https://github.com/mrdoob/three.js) — MIT; full text in [LICENSES/THREE-MIT.txt](LICENSES/THREE-MIT.txt).
- [`@dimforge/rapier3d` 0.21.0](https://github.com/dimforge/rapier) — Apache-2.0; full text in [LICENSES/RAPIER-APACHE-2.0.txt](LICENSES/RAPIER-APACHE-2.0.txt). The package's internal Rapier sources were not modified.
- [`@dimforge/rapier3d-compat` 0.21.0](https://github.com/dimforge/rapier) remains a development dependency path used by the upstream Node regression scripts; the browser entry imports standard `@dimforge/rapier3d`.

See package lockfile for resolved versions. Textures and sound credits retained from upstream are listed in [CREDITS.md](CREDITS.md).

## ThreeJS Biomes
Numeric plane terrain and climate routines in src/game/biomes are adapted from
[AskAlice/threejs-worldgen](https://github.com/AskAlice/threejs-worldgen/tree/625146fb58354c77fe884b4553c6bb0583c331ad/packages/biomes/src),
revision 625146fb58354c77fe884b4553c6bb0583c331ad, Apache-2.0 (LICENSES/threejs-biomes.txt).
The port strips TypeScript types and unused noise routines, adjusts terrain scales and the river datum,
and limits the Gaussian climate blend to temperate vegetation. No upstream rendering assets are included.
