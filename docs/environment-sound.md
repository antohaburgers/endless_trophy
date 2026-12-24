# Environment Sound Lab

Open Settings → Environment Sound Lab or visit environment-lab.html in the deployed app. Enable sound with a tap. Lab controls persist independently of the vehicle mix. The river is in front at 0°, then moves to one side as the camera rotates.

## Audio and signals

The 34 MP3 assets are original OpenAI Sound effects generated for Endless Trophy. Timed field and foley recordings were split, high-pass filtered at 55 Hz, RMS adjusted with peak headroom and encoded at 24 kHz. Stereo zones use 80 kbps and local sounds use mono 48 kbps. Individual named sounds are creative targets from the cue sheet. A listening pass on device is still needed. The mixer prepares overlapping cuts from each surface recording, crossfades loop seams and varies start, pitch and level. These are variations of a shared recording.

The game shares its existing context and engine output settings. Up to 16 gain/pan paths serve reusable decoded buffers. Source nodes are single-use. The listener uses the camera's world position and horizontal projection of its right vector. A sparse bank search runs every 280 ms. Narrow streams can fall between samples. Distant zones blend through gain automation.

Gravel uses dirt on rocky, wash and stair plans. Shrub contact is estimated from nearby low foliage instances. Chassis effects use Rapier contact impulses. Water depth uses the existing vehicle water plane and wheel hubs. The weather preference is reserved. Future weather layers can register clips and call play with the weather bus on each mixer tick. Snow and ice can be added to terrain once the simulation identifies them.

## Verification

Restore source.parts as in the Pages workflow, then run npm ci, npm run build, npm run pwatest, node tools/environment-test.mjs and node tools/engine-audio-test.mjs. Test offline after the service worker finishes installing. On iOS check pause, background, resume, camera switching and frame time with sound enabled and disabled.
