FindAUA v8.0.8 — Restore Original Quick Meetup Start-Time Dropdown

Baseline: FindAUA v8.0.7.

The Quick Meetup start-time selector is restored byte-for-byte to the component used in FindAUA v8.0.5: the compact in-app dropdown listing Today / Tomorrow, hour and minute, at 15-minute intervals. It is not the v8.0.6 native selector and not the v8.0.7 two-column clock.

The regular event hour/minute clock, smooth scrolling improvements, no-partner Discover layout, and mobile Post photo callout remain unchanged. All server and database files remain unchanged. No database migration.

QA: npm test 101/101; isolated Chromium at 320, 390, 768, 1024 and 1440 pixels; exact v8.0.5 Quick Meetup component verified; selector submission values 15-minute aligned; regular event clock remained functional.

Deployment: overlay patch onto an existing v8.0.7 source tree after keeping a current backup; rebuild/restart FindAUA container and check health. Never delete /app/data, .env or Docker volumes. ZIP contains paths under FindAUA/.
