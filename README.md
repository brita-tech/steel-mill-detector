# Steel mill shutdown detector

Uses free NASA night heat data to show which US steel mills have gone dark.

## Run it

Needs Node 22 or newer. No packages to install.

1. `node more-mills.mjs` downloads the 2021 to 2025 history (about 420 MB streamed, 5 MB kept).
2. Optional: put a free [NASA FIRMS key](https://firms.modaps.eosdis.nasa.gov/api/map_key/) in `nasa-key.txt` to fill in later nights.
3. `node detector.mjs` saves the latest nights and writes `detector.html`. Run it at least once a week so no nights are lost, or daily to hear about sudden stops sooner.

On Windows, a notification appears once when a mill newly goes dark. Test it with `node notify.mjs`.

## What was tested

| Script | Question | Answer |
|---|---|---|
| `factory-heat.mjs` | Do daytime images show a shutdown? | No clear signal |
| `night-heat.mjs` | Do night hot spots show it? | Yes, heat fell 79% at Granite City |
| `restart-check.mjs` | Does the heat return after a restart? | Yes |
| `more-mills.mjs` | Does heat track national steel output? | No |
| `sudden.mjs` | Can it catch short, sudden stops? | Yes, when the whole mill stops |

`sudden.mjs` flags a normally hot mill that shows nothing for 4 visible nights in a row. On past data it flags the July 2023 breakdown at Sinton, Texas on July 6, one day before the company announced it. That is hindsight: the rule was chosen with that case in view, and the update has to run soon after for that lead to be real. Most other stops start in the fall, when mills do planned maintenance.

The page covers 42 mills. The rule was set on the first 17, then run unchanged on 25 more from EPA's plant list. Published outages at Gallatin, SSAB Alabama and SSAB Iowa match stops it found there. Most stops are still unconfirmed, and mills with few other hot spots nearby (such as Pueblo, Colorado) are often impossible to judge.

Long drops compare heat per visible night with the last 12 months and with the same season in earlier years. On 2021 to 2026 data this cut alerts at the 50% level from 37 to 10, and those with no known cause from 32 to 6. The cost: Gallatin's 2021 shutdown now appears only as a sudden stop, and Cleveland's 2024 furnace outage is flagged in March 2025 instead of December 2024. The rule was picked after seeing this data, so expect it to do worse on new data.

It is good at whole-mill shutdowns. It missed a one-furnace rebuild at Gary Works in 2026. Two fixes were tried and dropped: a more sensitive level added about 40 alerts with no known cause, and the split of heat between spots inside a mill barely moved when a furnace was down. It is not a trading signal.

Data: NASA FIRMS (VIIRS), Microsoft Planetary Computer (Landsat, MODIS), us-atlas.
