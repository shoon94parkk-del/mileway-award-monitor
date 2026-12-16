# Mileway

Korean Air public **daily** award-seat explorer. It does not claim realtime inventory. A displayed result is a flight/date/cabin combination, not a remaining-seat count, and final availability must be confirmed on Korean Air.

## Current source and recovery state — 2026-12-16

The [guest round-trip test](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49741744179) at **16:14:21 KST** produced two seat requests from one search. Both received HTTP 403. No new seat data was published.

The [January 2027 comparison](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49726046915) repeated the guest ICN–LHR search after the cooldown with a fully future month. Its single request also received HTML HTTP 403 at **2026-12-16 14:24:24 KST**. The refusal occurs even when the selected month has no past days. Server collection remains blocked.

Korean Air is the only permitted availability source. The owner rejected the Roamile substitute: the independent workflow and command/import entry points are disabled, and prior encrypted history is retained without being used by the official site or alerts.

The accepted goal is **unattended collection directly from Korean Air on a server while the owner's PC is off**. A local Windows collector or a capture from the owner's browser does not satisfy that goal and is not a prerequisite for the server work.

The server must work **without login**. [The official guide check](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49717668891) reached the availability form without a login redirect. The single ICN–LHR December request matched the selected airports and date, then received HTML HTTP 403 at **2026-12-16 13:23:08 KST**. No calendar was returned. The exact refusal rule remains unknown.

The [earlier direct visit](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49695250286) also returned 403 at 10:44 KST. Both pages displayed the **2026-12-16 01:30** source marker. The last verified published seats still carry the **2026-11-12 01:30** marker.

The owner reports that manual ICN–LHR searches work in their usual browser. The automated collector creates a fresh isolated Chrome context. The existing read-only Windows capture is an optional comparison diagnostic only; it has not established a working server collection path. See [the server recovery evidence and acceptance criteria](docs/operations/official-session-recovery-2026-12-16.md).

Recovery requires a successful official server query, validated coverage of all **33 outbound and 14 return routes** and their required months, current source data, a valid publication verified on the live site, and successful scheduled server execution without the owner's PC or manual browser session. Canary success alone cannot authorize publication.

The Windows scheduled tasks were last documented as disabled, and GitHub airline scans are manual. The historical scheduling descriptions below do not imply that automatic official collection is currently running.

## Development memory

Before changing behavior, read `AGENTS.md`, `docs/project-memory.md`, `docs/regression-guardrails.md`, and `docs/decision-log.md`. Past scheduler/source/alert/mobile fixes are treated as regression contracts, not temporary patches.

## Current monitored scope

Mileway intentionally monitors the reduced verified scope below:

- Europe
- Americas
- Oceania: MEL/BNE/SYD/AKL
- Bali: DPS

Collection start priority is **Europe → Americas → Oceania → Bali**. Excluded regions are not silently re-added by display-name migration.

## Historical daily collection architecture

- `source-watch.yml` is a lightweight source watcher, separate from the expensive collector.
- `force-2305.yml` is the 23:05 KST recovery interlock.
- The free Cloudflare Worker in `worker/` checks every 10 minutes from 23:00 through 03:50 KST. The first eligible check dispatches the Windows collector; later checks are recovery attempts and skip any cycle that is already active or successful. It requires a repository-scoped `GITHUB_ACTIONS_TOKEN` secret with Actions read/write permission.
- Both use the shared KST cycle calculation in `src/collection-cycle.mjs`; the prewarmed 22:47/22:50 jobs target the upcoming same-day 23:00 cycle rather than the previous day.
- A stale Korean Air DOM timestamp is not treated as proof that the API is stale. After the refresh window, a guarded safety collection can run even if a US edge still serves the previous marker.
- Duplicate active collectors are blocked, and the 23:05 interlock does not start another collector when that cycle already has a successful run.
- `recover-access-limit.yml` checks hourly for an access-limited failure. After the sixty-minute cooldown it can dispatch the existing collector, using GitHub-only checks and the same duplicate protections. A successful full scan ends these recovery attempts.
- Regional collection uses two browser lanes by default. 403/429 access limits stop parallel mode and fall back conservatively rather than increasing concurrency.
- A completed region is queued to one isolated publisher immediately. The publisher uses a separate Git worktree, so Git rebases/pushes never replace source files underneath still-running collectors.
- Failed or incomplete regions never replace the last good published region.

GitHub scheduled workflows can still start late; schedule success, collection success, fresh airline source and notification success are separate states.

Deploy the free scheduler after authenticating Wrangler:

```bash
npx wrangler@4.131.2 secret put GITHUB_ACTIONS_TOKEN --config worker/wrangler.jsonc
npm run deploy:cloudflare
```

## Public operating state

`public-data/status.json` is the public status contract. Important fields include:

- `cycle_id`
- `collector_status`
- `source_status`
- `expected_source_at` / `observed_source_at`
- `last_successful_collection_at`
- `last_fresh_publication_at`
- `publication_id`
- `notification_status`
- region status records
- `error_code=ACCESS_LIMIT` / `retry_after_at` when the public source denied collection

The UI must not call stale airline source data “normal” just because a collection process completed successfully. `source_status=delayed` is displayed separately from collector health.

After an explicit public-source access limit, both collection workflows pause browser launches for sixty minutes from the observed denial. A cooldown preflight remains unsuccessful. Expiry only permits the next eligible run; it does not schedule a run, restore source access, or establish recovery. Skipped attempts do not clear the failure or renew the cooldown.

`public-data/health.json` remains an operational compatibility file; `status.json` is the preferred public interpretation layer.

## Public-site UX

- Past departures are excluded from normal search/calendar/stats while saved historical items can remain visible in their saved context.
- Prestige is the default visible cabin filter. Users can switch to Prestige + First or First only.
- Region, destination, month/date, weekend, cabin and sort are shared by the active filter summary.
- The download button exports the **current live publication and current filters**, not a stale Render copy of `/snapshot.json`.
- Mobile filter state and scroll position are preserved without forcing a whole-page reload for ordinary data refreshes.
- The status rail separates **collection / airline source / current result / my alerts**.

## Seat alerts

Alerts are private per device and delivered through the Render alert API. Do not put user rules or secret values in the public repository.

Canonical region IDs are independent of display/source labels:

| region_id | Display | Source examples |
|---|---|---|
| `europe` | 유럽 | 유럽 |
| `americas` | 미주 | 미주 |
| `oceania` | 오세아니아 | 대양주/괌 |
| `bali` | 발리 | 동남아시아/서남아시아 + DPS |

Legacy `발리`, `오세아니아`, `대양주/괌` rules are normalized to the canonical IDs. This prevents whole-region Bali/Oceania alert misses while keeping the intentionally reduced route scope.

The status rail shows the **current device's** Telegram link/rule state, not merely whether the global bot exists.

## Data integrity

- Prestige award class `O` and public First class `A` are preserved; Prestige upgrade class `Z` is excluded.
- `UNQUERYABLE` and collector failures are never converted to “no seats”.
- Incomplete collections cannot replace a completed published region.
- Both legitimate `OPENED` and `CLOSED` history events are supported; CLOSED events are not deleted to make CI green.
- Publication uses a single writer for Git/public-data updates.

## CI and deployment

CI runs all unit tests, source syntax checks and a complete cloud-site build. A GitHub push alone is not treated as production completion.

Render services:

- Static site: `mileway-hoon` — https://mileway-hoon.onrender.com
- Alert API: `mileway-alert-api-hoon` — https://mileway-alert-api-hoon.onrender.com

After an operational change, verify the actual Render Live commit because auto-deploy has previously lagged behind `main` even while configured as enabled.

## Manual collection

Actions → **Collect public daily award seats** → **Run workflow**.

The collector uses only Korean Air's public daily award-seat source. No airline login, CAPTCHA bypass or authentication circumvention is used.

## Europe to Incheon return awards

The site also has a **유럽 귀국편 검색** page at https://mileway-hoon.onrender.com/returns.html. It uses the currently verified European outbound destinations as the *European departure-airport* monitoring scope, with ICN as the fixed arrival airport. This is a separate daily collector, not a modification of outbound data.

- GitHub Actions: Collect Europe to Incheon award returns. The historical daily schedule was 03:40 KST; official airline scans are currently manual, as noted above.
- Source: Korean Air public **daily** award calendar; one-way, O (Prestige) and A (First), never Z upgrades.
- Browser UI selects Europe origin and ICN arrival, verifies each route's first API request against the UI, then only accelerates subsequent months if the direct query matches.
- Publication: public-data/returns.json; failures do not publish partial scans, and unqueryable route/months preserve previous seats only as **unverified**, excluded from current available counts.
- Site: filters by Europe departure city, month, dates, cabin and weekends; current ICN-outbound home remains unchanged.
- **Not yet enabled:** return-route Telegram push alerts. Existing outbound device alert rules are unchanged; adding return notifications needs direction-specific rules and API integration.
- First production collection requires a successful GitHub Actions run. A code deploy alone does **not** establish real return availability.

## Known work still in progress

- Persisting route/month checkpoints across separate GitHub runner executions.
- Coverage-aware `available / unavailable / unknown` alert state so an unqueryable gap never creates a false reopen notification.
- Message-level notification outbox/atomic claim for partial Telegram delivery failures.
- Full device-size browser QA and 7-day 23:00 operational validation.
