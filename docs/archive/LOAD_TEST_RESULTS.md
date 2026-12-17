> **HISTORICAL REPORT FOR OLDER VERSIONS.** Sharp and npm-install references below do **not** apply to FindAUA v7.2. See `V7_2_STARTUP_AND_SECURITY.md` for current release facts.

# FindAUA v6 security and capacity test results

Local run: October 25, 2026. Node.js 22.16.0, disposable SQLite database, 50 overlapping simulated users. The image decoder available locally was Sharp 0.34.1, while the published package now pins Sharp 0.35.5; retest after a clean VPS installation.

| Scenario | Requests | Local p95 | Success |
|---|---:|---:|---|
| 200 registrations in batches of 20 | 200 | 308 ms | 200/200 |
| Concurrent sign-ins | 50 | 768 ms | 50/50 |
| Event joins | 49 | 79 ms | 49/49 |
| Discussion messages | 50 | 90 ms | 50/50 |
| Member feed and chat reads | 100 | 63 ms | 100/100 |
| Simultaneous JPEG uploads (approx. 590 KiB input each; decoded/re-encoded) | 50 | 2,939 ms | 50/50 |
| Notification and gallery reads | 100 | 543 ms | 100/100 |
| Guest Discover reads on one IP | 150 | 61 ms | 150/150 |

All expected responses succeeded. The server's resident memory near test completion was ~282 MiB. The complete scenario ran in roughly 8 seconds. This is not a guarantee for a real cloud server, 24/7 load or DDoS resistance.

Security regression suite: `npm test` **50/50 passing**, including 45 previously available functional scenarios and 5 new verified-account, recovery, MFA, Host and spoofing checks.

Image-backed backup smoke test: SQLite integrity valid with one copied JPEG present. An additional empty-state backup check passed. Isolated browser layout check passed at 320, 390, 768 and 1440px with no horizontal overflow or uncaught JS error. Live localhost browser navigation was blocked by the sandbox.

See **`LAUNCH_RUNBOOK.md`** for external deployment-specific work still required.
