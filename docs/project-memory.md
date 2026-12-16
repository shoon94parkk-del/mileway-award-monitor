# Mileway project memory

Last updated: 2026-12-16

[Guest round-trip run 49741744179](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49741744179) selected both months as January 2027 for ICN–LHR. At 16:14:21.487 KST a single form submission produced two seat requests, both HTTP 403. Only the first matched the outbound comparison. The second was not validated against a return itinerary. No calendars, publication or verified reduction in requests resulted.

At 14:24:24.589 KST [run 49726046915](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49726046915) received one HTML HTTP 403 for ICN–LHR January 2027 through the same anonymous public menu. All three checked fields matched. Switching to a fully future month and waiting over an hour did not restore access. No calendar was received.

A late 403/429 can arrive while a dialog is being dismissed or the last calendar is settling. The collectors check again before accepting those results. A regression test with simulated responses reproduces the old misclassification. This change cannot make a refused request succeed.

The owner requires **no login**. [The official guide test](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49717668891) opened the guest availability form without a login redirect. Its only ICN–LHR December 2026 query matched all three checked fields and returned HTML 403 at 13:23:08.833 KST. The separate purchase link leads to login. Neither a page clock nor opening the form establishes calendar coverage.

The owner rejected Roamile as a substitute on 2026-12-16: Korean Air must remain the direct source. The independent workflow and its executable collection entry points are disabled; neither scheduled, push-triggered, manual nor imported collection may contact Roamile. Existing encrypted historical results remain untouched and must not enter official inventory or notifications. Both Windows collection tasks were last documented as disabled; GitHub-hosted airline scans remain manual. Historical Cloudflare dispatch and interlock notes below describe the prior setup, not the current schedule.

The accepted recovery goal is unattended, direct Korean Air collection on a server while the owner's PC is off. The owner explicitly rejected a PC-dependent solution. Do not make a local collector, an open personal browser window, or Windows screen capture a prerequisite or acceptance criterion for server recovery. The read-only capture remains an optional single-screen diagnostic only.

[Server verification run 49695250286](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49695250286), at code `14bb2077f6eced433767b5cbd9784b42c7d773a2` based on `ecda565`, passed all 40 preflight tests on Windows Server 2025 with installed Chrome `158.0.8127.108`. At 2026-12-16 10:44:17.120 KST, its one observed official ICN–LHR POST received HTML HTTP 403 (`ACCESS_DENIED`, Akamai marker hint). The observed origin/destination/date fields matched and preceding resource failures were zero; those observations do not identify the refusing rule or prove every session condition. Calendar coverage and collected rows were zero. This verifies that the current single-form server path remains blocked; it is not a code-test failure or successful collection.

That server page exposed the source marker `2026년 12월 16일 01:30`. Last-good published seats still use `2026년 11월 12일 01:30`, from the successful scan at 2026-11-12 09:25:55 KST. Keep these observations separate: a current page clock is not a new inventory result, and Mileway's stale publication is not proof that Korean Air stopped updating its source.

The owner reports that the same official ICN–LHR search succeeds in their usual Chrome/Edge window. This is user-reported manual access, not a new machine-verified server collection. The automated installed-Chrome collector creates a fresh isolated browser context; it does not use that already-successful window. The original successful collector also used an isolated context, and no new ordinary browser/session implementation defect has been established from the latest denial. Do not claim that transferring cookies, changing egress, or repeating earlier header/navigation fixes resolves it. See `docs/operations/official-session-recovery-2026-12-16.md` for evidence and remaining access questions.

Server recovery requires a successful official server query, complete validated coverage of 33 outbound and 14 return routes and their required months, current source data for both directions, valid publication verified on production, and an actual successful scheduled server run without the owner's PC or manual browser session. Code tests, a source-clock read, a canary, a local capture, or a cooldown expiry cannot replace these gates. A supported server-to-server service is only a candidate until Korean Air confirms the required award-availability entitlement, coverage, and permitted use.

## Product truth
Mileway is a Korean Air public **daily** award-seat explorer. It does not claim realtime inventory and does not expose a remaining-seat count when the source does not provide one. Final availability must be confirmed on Korean Air.

## Current monitored scope
The reduced verified scope is intentional:
- Europe
- Americas
- Oceania: MEL/BNE/SYD/AKL
- Bali: DPS

Collection priority: Europe -> Americas -> Oceania -> Bali.
Do not silently widen this scope during label/region refactors.

## Current production
Hoon_Lap Render workspace:
- Static site: `mileway-hoon` — https://mileway-hoon.onrender.com
- Alert API: `mileway-alert-api-hoon` — https://mileway-alert-api-hoon.onrender.com
- Alert KV/Redis state was migrated with the service so existing alert setup can survive workspace migration.

The old service names in the previous workspace are not the current production target.

## Historical collection architecture and preserved safeguards

The architecture below records prior automated operation and the safeguards that still apply when a full collector is explicitly resumed. It does not override the current manual/disabled schedule above.
- `source-watch.yml`: lightweight source watcher.
- `force-2305.yml`: 23:05 KST recovery interlock.
- Cloudflare Worker checks the cycle on a free cron and may dispatch missing GitHub Actions runs.
- Shared KST cycle logic lives in `src/collection-cycle.mjs`.
- Duplicate active collectors are blocked.
- A completed region is published independently through a single-writer path.
- Failed/incomplete regions never replace the last good published region.
- Parallel collection falls back conservatively when 403/429 access limits appear.
- Outbound health aggregates measured dependency/test/collection outcomes from all five workers. An overall scan failure is not evidence of failed tests; missing stage artifacts leave test outcomes unproven.
- Public `ACCESS_LIMIT` failures retain the observed time and impose a sixty-minute browser-launch cooldown in both collection workflows. Cooldown skips do not establish recovery or extend the timer. Expiry only permits the next explicitly resumed run; it does not schedule a run or establish recovery.
- The post-cooldown access check uses one public browser before the five-worker matrix. Both directions share a non-cancelling source concurrency group: the maximum simultaneous full-scan query browsers is five across the site. A successful recovery dispatcher is not proof of a successful search.

Important: scheduled workflow success, collector success, source freshness, publication freshness, and notification success are distinct states.

## Source freshness and public status
`public-data/status.json` is the main public interpretation contract.
Do not call the airline source fresh just because the collector ran successfully.
Fields such as `source_status`, observed/expected source timestamps, collection/publication timestamps, and notification state must remain distinct.

A stale DOM timestamp alone is not absolute proof that every edge/API is stale; guarded collection logic exists for that reason.

## Seat-state integrity
- Prestige public award class `O` and First class `A` are supported.
- Prestige upgrade `Z` is excluded.
- `UNQUERYABLE`/collector errors are not "no seats".
- Legitimate `OPENED` and `CLOSED` change records are both valid.
- Do not delete CLOSED events to satisfy a test; fix the test/model instead.
- Past departures are excluded from normal live search/calendar/stats.

## Alert model
Alerts are private per device and use the Render alert API.
Canonical region IDs are independent of display/source labels:
- `europe`
- `americas`
- `oceania` (source may say 대양주/괌)
- `bali` (source may say 동남아시아/서남아시아 + DPS)

Display-name migrations must not break whole-region alerts.
The status rail represents the current device's Telegram/rule state, not merely global bot availability.

## Mobile UX
- Mobile bottom navigation is kept on one row.
- Home navigation intentionally resets transient search/filter state so users return to a clean Home view.
- Existing saved favorites/alerts are not erased by Home reset.
- Mobile filter/scroll state for ordinary data refresh should not force a full page reload.
- Prestige is the default cabin view.

## Reliability history
Major hardening already implemented:
- source freshness separated from collector success
- 23:05 interlock / duplicate-cycle prevention
- region-level isolated publishing
- current-filter export
- alert region normalization
- Telegram outbox/atomic-claim work and stale-source alert suppression
- Cloudflare watchdog/retry with GitHub Actions backup
- workspace migration to Hoon_Lap with alert API endpoint update
- mobile Home reset and single-row nav

## Verification
- `npm test`
- source syntax checks
- cloud-site build
- actual Render service/commit verification after operational changes
- multi-day 23:00 operational observation remains important for scheduler reliability
