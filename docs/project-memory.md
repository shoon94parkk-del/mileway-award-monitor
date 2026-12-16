# Mileway project memory

Last updated: 2026-12-16

The owner rejected Roamile as a substitute on 2026-12-16: Korean Air must remain the direct source. The independent workflow and its executable collection entry points are disabled; neither scheduled, push-triggered, manual nor imported collection may contact Roamile. Existing encrypted historical results remain untouched and must not enter official inventory or notifications. Both Windows collection tasks were last documented as disabled; GitHub-hosted airline scans remain manual. Historical Cloudflare dispatch and interlock notes below describe the prior setup, not the current schedule.

The owner reports that the same official ICN–LHR search succeeds in their usual Chrome/Edge window. This is user-reported manual access, not a new machine-verified collection. The automated installed-Chrome collector creates a fresh isolated browser context; it does not use that already-successful window. The exact cause of its HTTP 403 remains unknown. A separate, read-only Windows accessibility capture can inspect the already-displayed official public calendar without launching a browser or issuing another query. It is a single-screen diagnostic, not a replacement full collector or publication pipeline. Local reports and one-route checks do not establish official recovery. See `docs/operations/official-session-recovery-2026-12-16.md`.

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
