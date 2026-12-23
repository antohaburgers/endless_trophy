# Vehicle integration

This experimental branch connects the existing DSP to the game audio mixer.
The main game is not deployed or merged by this branch.

- The new AudioWorklet uses actual drivetrain RPM, pedal, load and running state.
- Turbo is a smoothed acoustic estimate if no actual pressure field is available;
  it does not affect power or vehicle physics. Stock F6A is turbo in the game.
- Garage swaps and custom voice/displacement route into synth profiles; unsupported
  stock models use the matching architecture rather than a named exact recording.
- The legacy worklet retains the starter and acts as fallback for new worklet
  loading or processing failures. Both worklets share the existing AudioContext.
- Music, surface/tyre/mud/water channels, world generation, physics and save schema
  retain their existing paths. No update to the separate published laboratory.

Compare locally with `npm run dev`. Run `node tools/engine-audio-test.mjs` after
restoring the source archive and installing the locked dependencies. This exercises
garage mappings and route/mixer logic, not subjective sound or physical iPhone tests.
