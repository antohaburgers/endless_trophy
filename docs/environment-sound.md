# Environment Sound Lab

Open Settings → Environment Sound Lab or visit environment-lab.html in the deployed app. Enable sound with a tap. Lab controls persist independently of the vehicle mix. The river is in front at 0°, then moves to one side as the camera rotates.

## Audio and signals

The 33 MP3 assets are independent OpenAI Sound recordings processed at 24 kHz. Each clip has a single subject. The four stereo zones use 88 kbps and the mono effects use 64 kbps. Filters vary by material. Continuous sounds use long loops with crossfaded boundaries, randomized entry and subtle speed variation. Impacts play from their onset.

Wheel loads contribute to one energy-weighted source per material. Damp soil blends dry dirt with mud. Swamp contact combines sloshing water and quiet bubbles. Mud suction and ejection are triggered on entry into deep mud and the onset of wheelspin with hysteresis. Shrubs trigger once on entry.

The game shares its existing context and engine output settings. Up to 16 gain/pan paths serve reusable decoded buffers. Source nodes are single-use. The listener uses the camera's world position and horizontal projection of its right vector. A sparse bank search runs every 280 ms. Narrow streams can fall between samples. Distant zones blend through gain automation.

Gravel uses dirt on rocky, wash and stair plans. Shrub contact is estimated from nearby low foliage instances. Chassis effects use Rapier contact impulses. Water depth uses the existing vehicle water plane and wheel hubs. The weather preference is reserved. Future weather layers can register clips and call play with the weather bus on each mixer tick. Snow and ice can be added to terrain once the simulation identifies them.

## Verification

Restore source.parts as in the Pages workflow, then run npm ci, npm run build, npm run pwatest, node tools/environment-test.mjs and node tools/engine-audio-test.mjs. Test offline after the service worker finishes installing. On iOS check pause, background, resume, camera switching and frame time with sound enabled and disabled.
