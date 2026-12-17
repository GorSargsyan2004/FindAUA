# Load testing and scaling of FindAUA v6.0

## Architecture

One Node 22 server, one SQLite database with WAL and indexes, asynchronous salted scrypt, a bounded eight-in-flight image processing/write queue, browser-side JPEG re-encoding plus server-side metadata removal and structure checks (no native image decoder), lightweight event listing, 10-second chat polling, per-user API budgets and abuse safeguards. Caddy reverse proxy and a separately configured Cloudflare WAF shield the public endpoint. Keep **one application instance** with its persistent volume; do not create uncoordinated SQLite replicas.

## Tested developer scenario

`npm test` checks the original 45 features and additional security behaviors. `npm run test:load` uses an isolated database, creates 200 accounts, signs 50 in concurrently, joins 49 to an event, sends 50 messages, performs 50 simultaneous photo uploads (approximately 590 KiB each), accesses feed and notifications, and reads the public feed from many parallel requests. The upload pipeline now has zero server-side image dependencies; this sacrifices full pixel decoding/validation and should be reassessed if abusive uploads become a problem.

This is a **local short-burst benchmark**. It does not guarantee sustained performance, cloud-server throughput, mobile reliability, bot resistance or DDoS survivability. Before inviting 200+ students, repeat the benchmark and manual acceptance in staging on the *actual* VPS.

## Recommended initial host

Start with around 2 dedicated vCPU / 4 GB RAM / 30+ GB SSD, one Node server and Caddy. Track p95 logins, messages, photos, requests/sec, CPU saturation, heap/RSS, disk free and backup size. Increase RAM/CPU/SSD as measured usage demands. Use daily offsite encrypted backups and restoration drills.
