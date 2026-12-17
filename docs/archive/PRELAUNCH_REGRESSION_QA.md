# FindAUA v8.0.3 Regression Test Repair

2026-11-01 | Scope: isolated pre-launch source; not deployed to production.

## Test results

- Before test repair: 55 passed, 38 failed out of 93 tests.
- After test repair: 93 passed, 0 failed out of 93 tests.
- Repeated full-suite runs: 93/93 on each of two additional runs.
- No change in application files compared with the previous Privacy + Layout corrective patch.

## Why tests were failing and how they were repaired

1. Event test timestamps: future dates sometimes crossed 00:00 in Armenia. Added a local-noon fixture helper to make ordinary planned events consistently use same-day start and end times. Kept the site's real scheduling restrictions.
2. Monthly photo reset: on the first day of a month, prior-month photographs are intentionally deleted and there is no previous-day winner. Tests now check both month-boundary and ordinary-day expectations.
3. Photo quotas: a user may upload one photo per completed event and up to eight per day. Tests now create distinct completed events instead of trying to upload multiple images to one event.
4. Admin search regression: tests now search for a record still present after a previous admin removal, rather than asserting that a removed event exists.
5. UI markup: assertions now refer to the existing Additional filter and delegated click handler, rather than discontinued implementation strings.
6. Pagination and backup/restore: assertions now account for the actual seeded event count and monthly-retained photos; restore and migration checks verify a surviving image file and consent status.
7. Event ordering: test matches actual descending creation-time order.

## Quality gates and limits

This clears the existing automated regression suite at the present date, not a comprehensive certification of FindAUA. Local staging load tests, broad API checks and limited responsive tests have been conducted in the previous QA audit. Real production load, Cloudflare/TLS/network configuration, external email delivery, administrator 2FA, real-device flows, uptime, off-server restore, and security penetration testing still require separate verification.

## Installation and running tests

- To update ONLY local tests, extract `FindAUA_v8_0_3_Regression_Tests_Only.zip` into the server/project root, preserving the FindAUA/ folder structure; do not replace production code.
- To apply the previous source fixes plus corrected tests, use `FindAUA_v8_0_3_Prelaunch_All_Fixes_Clean_Tests_Patch.zip`. Its 4 source files are byte-identical to the earlier prelaunch privacy/layout patch.
- Full updated source archive is also available.
- From the project root, with Node 22.13+, run `npm test`. Tests use disposable local storage, not production data; they start test servers in local processes.
- Running `npm test` on a busy VPS will create temporary CPU/IO load; prefer staging or a separate development environment.

**Deployment status:** No files have been deployed to findaua.com by this audit.
