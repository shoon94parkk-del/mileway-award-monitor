# Mileway regression guardrails

Last updated: 2026-12-16

## Data truth
- Never call Mileway realtime inventory.
- Never invent numeric remaining seats from a boolean/public availability signal.
- Never map `UNQUERYABLE`, stale source, or collection failure to "sold out/no seats".
- Preserve valid `OPENED` and `CLOSED` history events.
- Past departures stay out of normal current search/calendar/stats.

## Scope
- Monitored route scope remains Europe, Americas, Oceania MEL/BNE/SYD/AKL, Bali DPS unless explicitly changed.
- Region label changes cannot silently broaden scope.
- Canonical region IDs must remain stable across UI/source label changes.

## Scheduler/collection
- Korean Air is the only permitted availability source. The owner rejected Roamile as a substitute on 2026-12-16. Keep the independent workflow and executable collection entry points disabled with no flag or environment-variable override. Preserve existing encrypted history without refreshing it; never put it or its decryption key into official snapshots, site assets or notifications.
- The accepted solution must collect directly from Korean Air on a server while the owner's PC is off. A local Windows collector, personal browser session, or screen reader is not an accepted replacement and must not be required before server work can proceed.
- Declare recovery only after a verified official server query, complete validated 33-outbound/14-return route and month coverage, current source data in both directions, valid publication confirmed on the live site, and actual unattended scheduled server execution. Tests, a one-route canary, a source-clock read and a cooldown expiry are separate evidence, never substitutes.
- A read-only capture of an already-displayed official calendar may validate one visible screen. It must establish the official URL, observed route/month, source clock and dated labels from that screen, reject ambiguous or incomplete captures, and keep unknown labels distinct from no seats. It must not launch browsers, send requests, copy credentials, publish data, notify, or clear collection failures. User-reported manual success and an isolated-window capture do not prove unattended collection or all-route recovery.
- A fresh page source marker cannot refresh the last-good seat snapshot by itself. Preserve the observed page clock and the published data's source clock separately; do not infer that Korean Air stopped updating because Mileway's collection was denied.
- Matching airport/date fields and no observed resource failures do not establish every session condition or the cause of a 403. Correct ordinary client defects only when supported by evidence. Do not introduce proxies, egress rotation, automation disguises, cookie/session transfer, CAPTCHA bypass, or alternative hidden endpoints to evade a refusal. A documented server interface must first confirm award-availability entitlement and permitted use.
- Windows runs serialize both directions and honor local and shared denial timestamps. The first query reuses the initialized form. The London-only probe cannot authorize publication without full route discovery and coverage.
- KST cycle logic remains centralized.
- Duplicate active collectors are blocked, including across cycle boundaries. Legacy automatic dispatch helpers must not repeat a completed failed full collection in the same daily cycle or dispatch during an active/unverified access-limit cooldown. Manual source access checks remain separate; this guard is not evidence of restored access.
- 23:05 recovery does not start another successful/active cycle.
- Cloudflare/GitHub recovery checks do not create duplicate heavy collectors.
- A failed/incomplete region cannot overwrite the last good region.
- Collector success and source freshness remain separate.
- Report measured worker-stage failures accurately; never label the full scan job result as a unit-test outcome.
- An explicit public-source access limit stops source queries and gates browser launches for sixty minutes. Do not move the observation timestamp forward on cooldown skips or count skipped workflows as successful cycles.
- A failed one-browser access check must not start the five-worker matrix. Outbound and return scans must not overlap or cancel each other. Canary output never enters published seat snapshots.
- Recheck observed 403/429 responses across asynchronous dialog dismissal and final pacing. A latched refusal takes priority over UNQUERYABLE and over any completed calendar from the same attempt.
- Run the exact Windows collector preflight suite in Windows CI. Workflow fixture checks must pass with both LF and CRLF; Linux-only success does not verify the production runner.
- Keep the latest measured failure stage visible even when an older access-limit observation remains unresolved for recovery scheduling.
- Passive query diagnostics must retain only bounded allowlisted metadata; raw requests, headers, cookies, browser error text and successful response bodies must not enter reports or logs. Diagnostic failures must not change collection results or prevent browser cleanup.
- Never add page-wide cache headers to public browsing: they can contaminate cross-origin resources. The standard installed-Chrome path retains native request headers, cache and networking; do not reintroduce legacy cache or protocol overrides as a speculative refusal fix.

## Alerts
- Device alert rules/secrets are private and not published.
- Whole-region Bali/Oceania alert matching survives display/source name differences.
- Stale source must not generate false new-seat notifications.
- Partial notification failure should be recoverable rather than silently lost.

## Mobile UX
- Bottom navigation remains a single row.
- Home returns to a clean transient filter/search state.
- Home reset must not delete saved favorites/alerts.
- Ordinary data refresh should not cause unnecessary full-page resets.

## Production
- Current static site: `mileway-hoon.onrender.com`.
- Current alert API: `mileway-alert-api-hoon.onrender.com`.
- Operational completion requires verifying the actual Render Live commit, not only GitHub push success.
