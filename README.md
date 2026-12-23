# Steel mill shutdown detector

Uses free NASA night heat data to show which US steel mills have gone dark.

## Run it

Needs Node 22 or newer. No packages to install.

1. `node more-mills.mjs` downloads the 2021 to 2025 history (about 420 MB streamed, 5 MB kept).
2. Optional: put a free [NASA FIRMS key](https://firms.modaps.eosdis.nasa.gov/api/map_key/) in `nasa-key.txt` to fill in later nights.
3. `node detector.mjs` saves the latest nights and writes `detector.html`. Run it at least once a week, or daily to catch short stops quickly.

## What was tested

| Script | Question | Answer |
|---|---|---|
| `factory-heat.mjs` | Do daytime images show a shutdown? | No clear signal |
| `night-heat.mjs` | Do night hot spots show it? | Yes, heat fell 79% at Granite City |
| `restart-check.mjs` | Does the heat return after a restart? | Yes |
| `more-mills.mjs` | Does heat track national steel output? | No |
| `sudden.mjs` | Can it catch short, sudden stops? | Yes, when the whole mill stops |

`sudden.mjs` flags a normally hot mill that shows nothing for 4 visible nights in a row. On past data it flags the July 2023 breakdown at Sinton, Texas on July 6, one day before the company announced it. Most other stops start in the fall, when mills do planned maintenance.

It is good at whole-mill shutdowns. It missed a one-furnace rebuild at Gary Works in 2026. It is not a trading signal.

Data: NASA FIRMS (VIIRS), Microsoft Planetary Computer (Landsat, MODIS), us-atlas.
