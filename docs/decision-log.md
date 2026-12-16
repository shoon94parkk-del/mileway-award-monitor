# Mileway decision log

Append-only high-risk decisions.

## 2026-12-16 — Check for late denials before accepting a screen

A simulated 403 arriving during the click that dismisses an unavailable-itinerary dialog was incorrectly returned as UNQUERYABLE. Check the observed refusal again after that click, before recording a result and before the outbound completion decision following the last delay. Preserve explicit UNQUERYABLE when the request was not refused. This fixes error handling. There is no evidence it caused the airline's rejection.

## 2026-12-16 — Separate guest availability from mileage purchase

Keep the server path anonymous per the owner's instruction. Run 49704299172 redirected to login on the purchase path. Run 49717668891 reached the public form from the visible availability menu without login and received HTTP 403 on the single December ICN–LHR request at 13:23:08.833 KST. Record the measured refusal for the existing cooldown. Preserve the November seat publication and leave scheduled airline collection disabled.

## 2026-12-16 — Root-cause evidence: historical retry storm

GitHub logs establish that on November 12 the outbound run 43125985343 published 403 covered and 26 unqueryable route-months, then return runs 43128609125 and 43131169068 each processed 172 covered and 10 unqueryable route-months. This totals 793 processed route-months in the 09:15–10:04 KST window, not a measured HTTP request count. At 23:00 the first observed outbound failure (43232763827) occurred on the first calendar query; all five workers passed validation. Comparing 31e4bb17 and 929fbd60 shows no outbound collector/workflow change. That old run did not record HTTP response codes, so its failure is not a proven 403. Both November 12 and 13 each show 24 failed full-collection runs spaced approximately ten minutes apart from 23:00 to 02:50 KST. The then-current Cloudflare cron and skipReason implementation explain the repeated dispatches: failed completed runs did not inhibit another full attempt. This is a demonstrated operational amplification defect, not proof of the initial edge refusal rule. The current server 403 at December 16 10:44:17 remains unresolved; repeated attempts and the earlier workload may have contributed, but the Akamai event logs are not available.

Harden both legacy dispatch helpers through one shared guard: any completed attempt in the same cycle, any active run regardless of cycle, and an active or unverified access-limit cooldown prevent automatic dispatch. No automatic scheduler is re-enabled, no airline request is made, and seat/status publications remain unchanged. A later eligible daily cycle can be considered only when an approved server source is restored. This prevents the observed retry storm; it does not restore source access or replace the required official query.

## 2026-12-16 — Require server-only direct collection and record the current one-form server result

The owner clarified that collection must run on a server while their PC is off and rejected the PC reader as a solution. This supersedes any interpretation of the earlier visible-window diagnostic as the recovery plan. Retain that reader only as an optional comparison diagnostic; do not require the owner to run it or keep a browser open. Korean Air remains the only availability source, and the disabled Roamile collector stays disabled.

Run one isolated server check of the current single-form collector, preserving native installed-Chrome networking, the shared collection concurrency group and the existing denial cooldown. [Run 49695250286 / job 153078764820](https://github.com/shoon94parkk-del/mileway-award-monitor/actions/runs/49695250286/job/153078764820), at commit `14bb2077f6eced433767b5cbd9784b42c7d773a2` based on `ecda565`, passed 40 preflight tests on Windows Server 2025 and Chrome `158.0.8127.108`. Its one observed official POST matched ICN, LHR and the selected date, but returned HTML HTTP 403 at `2026-12-16T01:44:17.120Z` (10:44:17.120 KST), classified `ACCESS_DENIED` with an Akamai marker hint. Recorded preceding resource failures were zero; calendar coverage and rows were zero. Do not identify an exact refusal rule from those diagnostics. The isolated check does not publish seats or run the full matrix.

The page source marker was `2026년 12월 16일 01:30`, while last-good published seats still have the `2026년 11월 12일 01:30` source marker. Record the new denial without overwriting valid seats or claiming that Korean Air's source has stopped updating. No new ordinary browser/session defect was established by this check; the already-corrected global headers and repeated first navigation are not new fixes. Do not respond to the refusal by changing egress, disguising automation, moving personal cookies, or querying hidden alternative endpoints.

Record the measured denial and `GITHUB_ACTIONS_WINDOWS_CHROME` origin in shared health, preserving last-good seats, source and success timestamps, and alert metadata. Rebuild public status with a retry threshold of `2026-12-16T02:44:17.120Z`; this is a local cooldown threshold, not a promise of restored access or a scheduled retry. Render the known server origin separately from the user's PC and unknown origins. Remove the stale product claim that collection runs daily at 08:30 on a PC; source and failure status remain independent of the origin label.

Recovery acceptance now explicitly requires server execution independent of the owner's PC: official query success, validated coverage for all 33 outbound and 14 return routes and required months, current source data for both directions, successful validated publication visible on production, and a successful unattended scheduled server run. A documented server-to-server integration is a candidate for investigation only until its award-availability rights and use conditions are confirmed. See [the current server recovery report](operations/official-session-recovery-2026-12-16.md).

## 2026-12-16 — Restore the direct-source requirement and inspect the successful official window

The owner explicitly rejected substituting Roamile data and requested a solution that obtains availability directly from Korean Air. This supersedes the independent-watch decision below. Disable the Roamile workflow's automatic triggers and all executable collection entry points, including manual/imported calls, while retaining historical encrypted results. Do not replace official inventory or clear the existing ACCESS_LIMIT state.

The owner reports that ICN–LHR returns a calendar when searched manually in their usual Chrome/Edge window. The installed-Chrome automation uses a new isolated context on every run; it does not inherit that window's session. This difference narrows the investigation but does not prove a cookie, IP, login or automation-detection cause. Existing matching route/month diagnostics validate only those fields. Prior header and single-form fixes did not establish recovery, and a replay of the old successful version also failed.

Add a read-only Windows UI Automation capture of the already-visible official public calendar. Establish source URL, result heading, actual route/month, source timestamp and dated seat labels from observed UI; expected arguments are comparisons only. Fail closed on unsupported or ambiguous layout and preserve unknown status. Do not launch another browser, navigate, query the airline, export credentials, reuse third-party data, publish, or send alerts. Unit tests validate the reader contract; actual Windows/official-screen execution remains a separate required validation. Full recovery still requires all 33 outbound and 14 return routes, fresh source data, publication and production verification.

## 2026-12-16 — Run the independent monitor on GitHub Actions

The owner requested collection on GitHub even while the PC is off. The official calendar still returned 403 on the single-form check. Run a separate daily monitor at 09:35 KST on public Roamile listing pages. Keep the existing 33 outbound and 14 return routes. Require all pages and route counts to agree, stop on refusal, and keep the previous result on failure. Only encrypted listings go to the award-watch-state branch. The private reader key stays with the owner. The official website, source health and Telegram pipeline do not ingest third-party listings.

## 2026-12-16 — Use one form for the Windows access check

The installed Chrome check returned an HTML 403 after a matching ICN–LHR query. Earlier resources loaded. The exact refusal rule is unknown. Remove the second navigation before the first query and limit the probe to the actual London selector. It still verifies the source clock, route and calendar. Full route discovery remains mandatory for publication. The Windows runner checks the latest denial from shared health, the probe and both directions before launching Chrome. A skip exits 75 and leaves the observation unchanged. A new denial can update health independently of seat data. Local-only mode validates both directions without writing to GitHub.

## 2026-11-15 — Observe the existing public query before changing request behavior

The original successful collector and the standard installed-Chrome collector both failed later. Code review did not establish an airport/month selection defect. Add passive, bounded diagnostics to the existing one-query canary to distinguish preceding page/resource failures and request-field mismatches from the observed refusal. Record only fixed phase/error/resource classifications, capped counts, HTTP statuses and equality booleans for the known outbound request fields. Never log raw requests, cookies, tokens, URLs, browser error text, or successful response bodies. Diagnostic observation does not change networking, session creation, UI clicks, denial stop behavior or publication eligibility. Run the same diagnostic tests in Windows preflight; actual calendar and publication evidence remain necessary before recovery is claimed.

Run `43659875635` verified matching outgoing airport/month fields and no observed preceding same-origin loading failure, but received another 403. It also exposed third-party fetch failures requiring classification. Replace the old manual multi-query diagnostic workflow with one standard-Chrome `--discover-only` invocation, sharing collection concurrency and publishing no seat/health results. This follow-up reads the public page and airport picker but never clicks a seat query; its success must never be interpreted as inventory access or recovery.

## 2026-11-15 — Replay the successful November 12 run without collector changes

The user explicitly requested the November 12 successful setup, so rerun all jobs of `43125985343` at its original SHA `31e4bb17` as attempt 2. Confirm the original workflow, source, five route partitions, image, Node/npm/Playwright and commands rather than approximating them with current code. All five workers passed their fourteen tests and then failed the first route/month twice without a verified result calendar; publication was skipped. The legacy code does not emit HTTP-denial diagnostics, so do not attribute a newly measured 403 to this attempt. Its status job incorrectly passes the overall scan failure as the test outcome; correct the resulting public `last_error_step` to `collection` using the measured step results, retaining the actual earlier denial timestamp and last-good publication. Keep the current production collector and its guards unchanged.

## 2026-11-15 — Preserve native browser headers for public resources

The public-navigation helper injected `Cache-Control` and `Pragma` into every browser request. Retained browser logs showed third-party scripts/fonts/fetches failing CORS preflights for these headers. A two-origin local browser reproduction confirmed the defect: the old helper sent an unsupported OPTIONS preflight and failed; with native request headers, the same resource loaded through a normal GET.

Remove page-wide extra headers. Retain the Chromium cache-disabled setting, cache-busted navigation URL, Seoul timezone, public UI route selection, and access-limit stop behavior. This fixes the demonstrated resource-loading defect; it does not by itself prove why a particular airline query was denied. The same polluted client also had a historical successful query, so verify the updated client through one ordinary public canary before claiming restored access.

Windows CI and runtime preflight now include navigation and denial-observer tests. Safe denial diagnostics may identify a known edge-provider marker, but generic HTML/403 remains unattributed and no vendor hint establishes an exact blocking rule.

## 2026-11-14 — Explicit immediate manual retry, with bounded denial diagnostics

After the current cooldown was explained, the user explicitly requested an immediate rerun. `workflow_dispatch` therefore has an optional `retry_now` input, false by default. Only an explicit manual dispatch can skip the local waiting period; scheduled and push-triggered runs retain it. This does not skip the single-browser check, permit failed queries to publish, or change any airline request/access mechanism.

For the next received 403/429 only, collect a bounded safe diagnostic: HTTP status, allowlisted content type, response format, and a conservative error-kind enum. Inspect at most a 16 KiB error envelope and wait at most one second before browser teardown. Never store or log raw error bodies, cookies, tokens, or availability data. A response format alone does not identify the refusing system.

## 2026-11-14 — Verify the Windows preflight on Windows

Runs `43602576432` and `43603463237` failed before querying the airline. Two workflow-contract tests introduced with the single-browser access check parsed raw YAML with LF-only regular expressions; Windows checkouts used CRLF, so the assertions failed even though the workflow gates were present. Normalize fixture line endings and exercise the same full contract against both LF and CRLF. Keep the contract assertions intact.

CI now runs the exact four-file collector preflight suite on a Windows runner as well as the full Ubuntu suite/build. This job does not launch a browser or contact the airline. An older unresolved access-limit observation can keep recovery eligible, but public status must show the latest measured preflight test failure as `tests`, separately from that old access state. Only an actual completed scan/publication establishes recovery.

## 2026-11-14 — A real denied retry is not a completed search

Verification run `43546142771` started at 02:24:40 UTC after the cooldown expired. All five Windows workers reached the public source and received HTTP 403 on their first award query; no route/month result was collected and publication was skipped. Keep the current state failed and the last-good seat data intact. A lightweight recovery job succeeding means only that it dispatched or deferred work.

Subsequent full scans require a one-browser public UI access check before the five-way matrix. Outbound and return workflows share a non-cancelling concurrency group so they cannot create ten simultaneous airline-query browsers. The access check uses the same route selection and rendered calendar, never another host, credential, or bypass. Display access denial distinctly from generic collection failure. Device alert state must be read from the current `mileway-alert-api-hoon` production service.

Measured healthy runtime, concurrency evidence, and estimates are recorded in `docs/operations/collection-runtime.md`; access-denied collection has no verified completion ETA.

## 2026-11-14 — Respect public-source access limits with a bounded cooldown

An explicit public collection report `failure_code=ACCESS_LIMIT` is preserved separately from the failed stage, with its observed timestamp. Public status reports `ACCESS_LIMIT` and a retry time sixty minutes after that observation. Both outbound and return workflows check the latest shared health before starting browsers; an active cooldown fails preflight rather than producing a green collection cycle. Skipped scans and successful source watchers do not clear the failure or advance its timestamp. The gate automatically permits collection after sixty minutes; only a completed successful scan establishes recovery. Last-good seats and source freshness remain independent of this access state.

## 2026-11-14 — Collection errors reflect measured runner stages

Five-runner outbound job failures no longer imply failed unit tests. Each runner records only its worker id and dependency/test/collection step outcomes in a short-lived artifact; the status job aggregates all five. Missing evidence leaves dependency/test outcomes unproven and preserves the overall collection failure instead of inventing a test result. Failed outbound/return runs retain only public collection reports and diagnostics as short-lived artifacts; credentials and private alert state are excluded. Source freshness, last-good publication, and notification checks remain independent.

## 2026-11-11 — Europe → ICN return exploration, isolated from outbound

User-requested direction expansion is implemented as an isolated daily browser collector + independent return report and new site page. The verified list of European outbound destinations is reused only as a list of European departure candidates; live Korean Air UI must confirm reverse-origin selectability. API requests must be verified as origin=European airport, destination=ICN and consistent with the public UI before direct acceleration. UNQUERYABLE is never no-seat; failures cannot overwrite a successful snapshot. Return Telegram alerts are intentionally not yet wired and must not be inferred from outbound alert coverage.

## 2026-09-22 — Durable project memory
Added repository-level rules, memory, guardrails, and regression contract so scheduler/source/alert fixes are not later reverted.

## 2026-09-21 — Move production to Hoon_Lap
Static site and alert API were migrated to the Hoon_Lap Render workspace as `mileway-hoon` and `mileway-alert-api-hoon`. Client/service-worker endpoints and portable alert encryption were updated so existing alert devices could recover after migration.

## 2026-09-21 — Home reset navigation
Home navigation intentionally clears transient search/filter state for a clean Home view while preserving saved data. Mobile navigation remains one row.

## 2026-09-17 — Free watchdog + GitHub backup
A Cloudflare Worker checks for same-cycle success and dispatches missing Actions runs with bounded retries. Heavy collection must not be duplicated; GitHub cron remains a backup.

## 2026-09-13 — Source freshness is not collector success
A successful collection can still be based on stale upstream source data. Public status therefore keeps collector health, source freshness, publication freshness, and notification state separate.

## 2026-09-13 — Preserve CLOSED events
Valid history includes both OPENED and CLOSED. When a test assumed every event was OPENED, the test/model was the bug; valid CLOSED data must not be removed.

## 2026-09-13 — Canonical alert region IDs
UI/source display names differ for Bali/Oceania. Alerts use canonical region IDs so label changes do not break region-wide matching.

## 2026-09-01 — Public daily scope and no seat-count guessing
The system uses public Korean Air daily award data without login/circumvention. A result means availability was observed for flight/date/cabin; it is not a numeric seat-count claim.
