# Endless Trophy — Physics Lab v0.1

Open the playable lab at **https://antohaburgers.github.io/endless_trophy/** after the GitHub Pages deployment finishes.

The complete source is in `source.parts/` as base64 chunks of a gzipped Git archive. The Pages workflow assembles and extracts it before `npm ci` and `npm run build`. To work with the source locally, concatenate `source.parts/part-*`, base64-decode, and extract the resulting `.tar.gz`.

Upstream physics revision: `Arz-Gev/offroad` at `3cd0f503d242a7eee6b571051b009749be8744d1`. See the local README and notes included in the archive for controls, test results and limitations.