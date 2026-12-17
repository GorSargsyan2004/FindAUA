# Migration package verification — 2026-11-29

Baseline: recovered complete FindAUA v8.0.18 archive, SHA-256 d2339c816ca2d4d2e3368185a8bbdb4ab3e008defb1895fbd6e69bfca630a766. Application source and version unchanged. New deployment defaults use direct Caddy HTTPS, an example .am hostname, closed registration, and an ended giveaway for empty databases. Existing campaign records are unchanged. Old Cloudflare-only configuration retained separately.

Executed locally using Node 22.16.0:
- 136/136 application tests passed, including backup and restore with data and media.
- Production-mode hostname findaua.am: health 200, public events 200, public moments 200, expected v8.0.18 asset token; old hostname rejected with 421. HTTP checks used a local listener and explicit Host header, not a real DNS/TLS connection.
- Disposable empty-database snapshot verified, restored, and verified again; second restore into nonempty target correctly refused.
- New Bash restore wrapper syntax checked. Docker and Caddy executables are unavailable in this environment, so container restore wrapper and live HTTPS were not exercised. No live VPS or domain was configured.
- No real student database, photo upload directory, .env, email key, or private backup is included. Existing-data recovery requires a separately obtained consistent backup.
