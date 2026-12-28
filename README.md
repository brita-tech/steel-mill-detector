# Steel mill shutdown detector

Uses free NASA night heat data to show which steel mills have gone dark: 42 in the United States and 40 in Europe and East Asia.

**[See the live page](https://brita-tech.github.io/steel-mill-detector/)**. Automatic updates are paused, so it shows the mills as of the date at the top of the page.

![The detector's page: a map of the mills and one mill's heat history](docs/screenshot.png)

## The short version

- Daytime satellite images did not show a known furnace shutdown. Night heat did: it fell 79%.
- It is good at noticing when a whole mill goes dark. It often misses one furnace stopping at a large US mill.
- Heat did not track national steel output, so this is not a trading signal.
- Most alerts have no confirmed cause. They are automatic guesses, not news about a company.
- The rules were picked using past data. The page keeps a scorecard of every alert since December 24, 2026, which is the fair test.

## Run it

Needs Node 22 or newer. No packages to install.

1. `node more-mills.mjs` downloads the 2021 to 2025 history (about 420 MB streamed, 5 MB kept).
2. `node overseas.mjs` does the same for Europe and East Asia (about 450 MB streamed).
3. Optional: put a free [NASA FIRMS key](https://firms.modaps.eosdis.nasa.gov/api/map_key/) in `nasa-key.txt` to fill in later nights.
4. `node detector.mjs` saves the latest nights and writes `detector.html`. Run it at least once a week so no nights are lost, or daily to hear about sudden stops sooner.

The public page is updated by `.github/workflows/weekly.yml`, which is paused. When enabled, it runs every Sunday. Its saved nights are on the `data` branch. It needs no NASA key.

On Windows, a notification appears once when a mill newly goes dark. Test it with `node notify.mjs`.

## What was tested

| Script | Question | Answer |
|---|---|---|
| `factory-heat.mjs` | Do daytime images show a shutdown? | No clear signal |
| `night-heat.mjs` | Do night hot spots show it? | Yes, heat fell 79% at Granite City |
| `restart-check.mjs` | Does the heat return after a restart? | Yes |
| `more-mills.mjs` | Does heat track national steel output? | No |
| `sudden.mjs` | Can it catch short, sudden stops? | Yes, when the whole mill stops |
| `overseas.mjs` | Do the same rules work in Europe and Japan? | Yes for full closures, mixed for one furnace |

`sudden.mjs` flags a normally hot mill that shows nothing for 4 visible nights in a row. On past data it flags the July 2023 breakdown at Sinton, Texas on July 6, one day before the company announced it. That is hindsight: the rule was chosen with that case in view, and the update has to run soon after for that lead to be real. Most other stops start in the fall, when mills do planned maintenance.

The US part covers 42 mills. The rule was set on the first 17, then run unchanged on 25 more from EPA's plant list. Published outages at Gallatin, SSAB Alabama and SSAB Iowa match stops it found there. Most stops are still unconfirmed, and mills with few other hot spots nearby (such as Pueblo, Colorado) are often impossible to judge.

Long drops compare heat per visible night with the last 12 months and with the same season in earlier years. On 2021 to 2026 data this cut alerts at the 50% level from 37 to 10, and those with no known cause from 32 to 6. The cost: Gallatin's 2021 shutdown now appears only as a sudden stop, and Cleveland's 2024 furnace outage is flagged in March 2025 instead of December 2024. The rule was picked after seeing this data, so expect it to do worse on new data.

A stop is labeled "likely planned" from its date alone: September to November, or a stop that runs through Christmas. Today's readings are left out until the day ends in UTC, because half a night of satellite passes can make a running mill look dark.

## Overseas

The US rules run unchanged on 40 large steelworks: 25 in Europe and 15 in East Asia. They are compared only with each other.

**Long drops are the useful signal there.** Since 2021 there were 16, and 12 match a reported furnace stop. Most big steelworks have several furnaces, so they rarely go fully dark: only 4 of 16 sudden stops are confirmed.

Three checks, from easiest to hardest:

| Check | Long drops matching news |
|---|---|
| First 18 mills, 2021 to 2025 | 6 of 6 |
| 22 more mills, alerts [committed](https://github.com/brita-tech/steel-mill-detector/commits/main/overseas.mjs) before looking up any news | 5 of 7 |
| New alerts in 2026, on nights added after the rules were fixed | 1 of 3 |

The numbers are small, but the last row is the fairest and the weakest. The matches were looked up after seeing each alert, so a match can still be luck.

**Two full closures** were caught by both rules:

| Mill | Closed | Sudden-stop alert possible | Long-drop alert |
|---|---|---|---|
| Port Talbot, Wales | [Sep 30, 2024](https://www.rte.ie/news/business/2024/0930/1472685-last-blast-furnace-shuts-down-at-port-talbot-in-wales) | Oct 22 | Sep 2024 |
| Keihin, Japan | [Sep 16, 2023](https://gmk.center/en/news/japans-jfe-steel-stopped-blast-furnace-production-at-the-keihin-steel-plant/amp/) | Sep 26 | Nov 2023 |

**One unplanned breakdown** was caught: a [slag leak at Muroran, Japan](https://www.argusmedia.com/en/news-and-insights/latest-market-news/2760150-japan-s-nippon-steel-shuts-muroran-mill-because-of-fire) in September 2025.

**Known misses:**

- Pohang, South Korea, flooded in September 2022. Clouds hid it on nearly every night.
- [Chiba, Japan](https://www.steelorbis.com/steel-news/latest-news/jfe-steel-expects-600000-mt-production-loss-after-flooding-at-chiba-works-1480154.htm), flooded in 2026. It was dark on all 5 visible nights from September 3 to 22, but it is normally hot on just under 80% of visible nights, so the rule did not apply.
- [Dunkirk and Gijon](https://www.steelmarketupdate.com/2023/04/05/two-arcelormittal-bfs-out-of-commission-shipment-delays-expected) furnace fires in 2023.

## Limits

It is good at whole-mill shutdowns. It missed a one-furnace rebuild at Gary Works in 2026. Two fixes were tried and dropped: a more sensitive level added about 40 alerts with no known cause, and the split of heat between spots inside a mill barely moved when a furnace was down. It is not a trading signal.

Data: NASA FIRMS (VIIRS), Microsoft Planetary Computer (Landsat, MODIS), us-atlas.

Code: [MIT license](LICENSE).
