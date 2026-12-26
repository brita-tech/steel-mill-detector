# Steel mill shutdown detector

Uses free NASA night heat data to show which US steel mills have gone dark.

**[See the live page](https://brita-tech.github.io/steel-mill-detector/)**, updated every Sunday.

![The detector's page: a map of 42 mills and one mill's heat history](docs/screenshot.png)

## The short version

- Daytime satellite images did not show a known furnace shutdown. Night heat did: it fell 79%.
- It is good at noticing when a whole mill goes dark. It often misses one furnace stopping at a large US mill.
- Heat did not track national steel output, so this is not a trading signal.
- Most alerts have no confirmed cause. They are automatic guesses, not news about a company.
- The rules were picked using past data. The page keeps a scorecard of every alert since December 24, 2026, which is the fair test.

## Run it

Needs Node 22 or newer. No packages to install.

1. `node more-mills.mjs` downloads the 2021 to 2025 history (about 420 MB streamed, 5 MB kept).
2. Optional: put a free [NASA FIRMS key](https://firms.modaps.eosdis.nasa.gov/api/map_key/) in `nasa-key.txt` to fill in later nights.
3. `node detector.mjs` saves the latest nights and writes `detector.html`. Run it at least once a week so no nights are lost, or daily to hear about sudden stops sooner.

The public page is updated by `.github/workflows/weekly.yml`. Its saved nights are on the `data` branch. It needs no NASA key.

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

The page covers 42 mills. The rule was set on the first 17, then run unchanged on 25 more from EPA's plant list. Published outages at Gallatin, SSAB Alabama and SSAB Iowa match stops it found there. Most stops are still unconfirmed, and mills with few other hot spots nearby (such as Pueblo, Colorado) are often impossible to judge.

Long drops compare heat per visible night with the last 12 months and with the same season in earlier years. On 2021 to 2026 data this cut alerts at the 50% level from 37 to 10, and those with no known cause from 32 to 6. The cost: Gallatin's 2021 shutdown now appears only as a sudden stop, and Cleveland's 2024 furnace outage is flagged in March 2025 instead of December 2024. The rule was picked after seeing this data, so expect it to do worse on new data.

A stop is labeled "likely planned" from its date alone: September to November, or a stop that runs through Christmas. Today's readings are left out until the day ends in UTC, because half a night of satellite passes can make a running mill look dark.

## Overseas test

The US rules ran unchanged on 18 large steelworks in Europe and Japan, 2021 to 2025. They flagged both sites that stopped making iron for good:

| Mill | Closed | Dark from | Sudden-stop alert possible | Long-drop alert |
|---|---|---|---|---|
| Port Talbot, Wales | [Sep 30, 2024](https://www.rte.ie/news/business/2024/0930/1472685-last-blast-furnace-shuts-down-at-port-talbot-in-wales) | Oct 1 | Oct 22 | Apr 2025 |
| Keihin, Japan | [Sep 16, 2023](https://gmk.center/en/news/japans-jfe-steel-stopped-blast-furnace-production-at-the-keihin-steel-plant/amp/) | Sep 21 | Sep 26 | Nov 2023 |

Of 8 long drops, 7 match a reported furnace stop: those two, [Kashima](https://steelwatch.org/press-releases/nippon-steels-latest-coal-based-blast-furnace-closure-highlights-its-lack-of-tangible-green-transformation-plans/) (2025), [Kosice](https://eurometal.net/slovakias-us-steel-kosice-temporarily-idles-a-second-blast-furnace/) (2022), [Taranto](https://steelorbis.com/steel-news/latest-news/acciaierie-ditalias-taranto-plant-shut-down-completely-for-first-time-ever-1340460.htm) (2024), [Dunkirk](https://eurometal.net/arcelormittal-to-idle-dunkirk-bf-for-three-months-for-major-overhaul/) (2025) and [Scunthorpe](https://www.argusmedia.com/en/news-and-insights/latest-market-news/2490618-british-steel-production-glitch-sparks-delivery-delays) (2023). Fos-sur-Mer (2024) has no cause found. The matches were looked up after seeing the alerts, which makes them look better than a blind test would.

It missed at least two 2023 furnace fires, at [Dunkirk](https://gmk.center/en/news/arcelormittal-dunkirk-continues-the-restoration-of-blast-furnace-4/) and [Gijon](https://eurometal.net/arcelormittal-to-restart-gijon-bf-b-next-week/). A sudden stop is slow to confirm where few other hot spots are nearby, as at Port Talbot.

## Limits

It is good at whole-mill shutdowns. It missed a one-furnace rebuild at Gary Works in 2026. Two fixes were tried and dropped: a more sensitive level added about 40 alerts with no known cause, and the split of heat between spots inside a mill barely moved when a furnace was down. It is not a trading signal.

Data: NASA FIRMS (VIIRS), Microsoft Planetary Computer (Landsat, MODIS), us-atlas.

Code: [MIT license](LICENSE).
