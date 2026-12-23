# Blocked or Gone?

<!-- coolcode:guide -->
Compare the number of tests and participating networks on each day. Select a date to check how many networks the results represent, share that day or send the first public hostname and year to Domain Biography to look for archived pages.

On May 26, 2025, OONI confirmed blocking in two of three Internet Archive tests in Indonesia. Nine Canadian tests showed no anomaly. Step through nearby days, jump to another day with confirmed blocking or switch to a Canadian sample that refreshes daily. The page reads saved tests. Choose an individual network or compare two networks in the same case. Shared-day totals use only dates tested on both sides. Open the original OONI measurements or download the daily counts, including coverage gaps.
The separate Québec policy record explains Loto-Québec’s December 2026 access decision about proposed gambling-site blocking, without treating it as a network measurement.
<!-- /coolcode:guide -->

**Find a saved case** searches the local library by hostname, country, year or a combination of terms. Select a date in the two-row strip or use the arrow keys. Each day shows confirmed blocking first, followed by an anomaly, a normal result or all failures. Stripes mark a day without tests. The cards give the full distribution.

**Next difference** jumps to a day with a confirmed block and a normal result for the same hostname in two countries or two distinct numbered networks. The tests can be hours apart. This cannot establish a nationwide block. Copy the link to reopen the date, networks and chart settings.

[Browse websites](https://coolcode.ca/blockedorgone/domains/) or [browse countries](https://coolcode.ca/blockedorgone/countries/).

Explore OONI Web Connectivity measurements for specific hostnames and UTC periods. The historical library includes matched Canadian observations where tests exist, alongside cases such as Internet Archive access in Indonesia, Telegram in India and several social platforms in Guinea. The rolling Canadian selection includes GitHub, CBC, Canada.ca, the Internet Archive and other websites. Testing the website does not establish the status of its mobile app.

The case filter separates fixed historical periods from rolling samples and can narrow the library to periods containing any confirmed result. The jump button uses confirmed counts in the first selected network. The daily cards distinguish missing tests from failed tests and only compare evidence for the same hostname.

Select a comparison period that overlaps the first. Both charts follow the first period and share one scale. Use the date picker, bars or arrow keys to inspect a day. The common-day table pools all tests on dates tested on both sides. It includes failed tests in the denominator. The event split covers the first selection only and uses the date highlighted in the linked OONI finding. No comparison establishes causality or national availability.

The link beside the CSV button includes the selected networks, case IDs, day and display mode. Rolling links follow the current capture. Save a CSV to preserve the observed values. Empty counts mean there were no measurements or that the day fell outside the period, as identified in the coverage column. A measured zero remains zero.

[Compare the Internet Archive samples](https://coolcode.ca/blockedorgone/?case=archive-id&compare=archive-id-reference-ca&day=2025-05-25#coverage). The coverage calendar counts days with any test (including failures) and distinct known network numbers over the displayed days within each source period. Network 0 stays unlisted. When breakdowns are unavailable, the count remains unknown. The optional Domain Biography link carries the first saved hostname and selected year into a separate historical lookup. Archive captures cannot establish local access.

Filtering runs locally against saved public aggregates. Opening a source link or submitting a lookup sends the selected parameters to OONI. The form extracts the hostname from a URL. DNS Lens receives the hostname for a separate optional current lookup. The page never connects to a tested site.

## Develop and deploy

Run `node --test tests/evidence.test.cjs` to check search and daily evidence logic. Run `python3 tests/browser_smoke.py` after the offline build with Playwright and Chromium installed for the interaction tests. The local typefaces in `site/fonts` are distributed under the accompanying SIL Open Font Licenses.

```sh
python3 scripts/build.py
python3 -m http.server 8080 --directory dist
```

Open `http://localhost:8080/`. The build uses Python 3's standard library and outputs a static site under `dist/`. Asset paths are relative for the CoolCode.ca project path. No API key is required.

By default builds re-fetch the rolling Canadian cases. The historical cases use a checked-in source snapshot, which is also the fallback if a rolling refresh fails. The UI shows the retrieval date. Each rolling window ends with the latest complete UTC day. Run `python3 scripts/build.py --offline` for a reproducible local build using the seed. To revise the historical cases or update the checked-in fallback, edit `data/cases.json` as needed and run `python3 scripts/build.py --refresh-seed`. Review `data/snapshot.json` before committing the update.

## Expand or customize

Add an entry to `data/cases.json` with a stable ID, the exact measured hostname, country name and ISO code, and either an inclusive `since` and exclusive `until` date or a rolling `days` count. Link the OONI finding when one exists. Optionally add a `featured` link label, a matching `compare` case ID and `default: true` on the preferred initial case. Check that the source returns measurements for this hostname and period, then refresh the seed and run the offline build. Verified domains appear automatically in the filters, static evidence pages and project sitemap. Keep cases for different hostnames distinct even when they represent the same service. URLs saved with `?case=ID#cases` reopen that chart.

Run `python3 -m unittest discover -s tests -v` and `node --check site/app.js`. After the offline build, run `python3 tests/browser_smoke.py` with Playwright and Chromium installed. Set `CHROMIUM_PATH` for an existing browser. Commit the configuration, validated seed, source and tests together and push to main. The Pages workflow updates rolling cases and publishes the domain and country guides in `sitemap.xml`. Check `data-status.json` and a comparison after deployment.

## Data and interpretation

The optional second aggregation groups by probe ASN and UTC day. The builder keeps the network breakdown only when every outcome on every day sums to the independent daily totals. Missing or inconsistent breakdowns leave the aggregate available. Network number zero represents unlisted observations and its evidence links open the whole country selection. In the saved JSON, each network maps dates to counts in the order `ok, anomaly, confirmed, failure`. These are networks where tests ran. They can differ from the network hosting the website.


- Source: [OONI API](https://api.ooni.io/), JSON v1 aggregation and measurement metadata endpoints. See [OONI data access](https://docs.ooni.org/data/) and the [Web Connectivity methodology](https://ooni.org/nettest/web-connectivity/).
- This build selects daily counts for the configured domains, countries and time windows. It keeps OONI’s mutually exclusive aggregate labels and includes sparse dates as gaps in the charts and static daily tables. The static domain summaries and site map are built from saved periods with at least one measurement. Example links retain source measurement IDs and a small amount of descriptive metadata. The API is intended for lightweight queries. Arbitrary searches run on OONI Explorer.
- Testing coverage is uneven. An anomalous measurement can reflect interference or a network or server issue. Confirmed measurements matched OONI’s documented fingerprints. Even a series of measurements establishes observations for the tested networks and time window only.
- Data copyright © 2020 Open Observatory of Network Interference (OONI), under the [OONI data license](https://github.com/ooni/license/blob/master/data/LICENSE.md). The adapted files `data/snapshot.json` and `dist/snapshots.json` are shared under [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-nc-sa/4.0/).

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/blockedorgone/actions) with the [published freshness data](https://coolcode.ca/blockedorgone/data-status.json).
<!-- /schedule-reliability -->

## Published freshness

`data-status.json` exposes the oldest `capturedAt` among configured rolling cases. A failed refresh or offline build keeps the retained source date; a missing capture yields `null`. Fixed historical examples are excluded from the daily freshness check.

## Québec policy record

The dedicated policy section summarizes Loto-Québec’s December 22, 2026 access-to-information decision (06122.05.1018): the specific blocking scheme was never implemented, the statutory list under section 260.34 was not prepared, and technical implementation would have rested with ISPs. No responsive documents were held by Loto-Québec. See the [Supreme Court case file 39774](https://www.scc-csc.ca/cases-dossiers/search-recherche/39774/) for judicial history. The personal correspondence and original letter are not included. This is separate from the measured OONI cases and does not prove the absence of other forms of blocking or documents held by others.
