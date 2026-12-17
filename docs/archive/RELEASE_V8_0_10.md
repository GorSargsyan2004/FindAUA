# FindAUA v8.0.10 — Live updates

**Base:** exact FindAUA v8.0.9. This patch is not intended for v8.0.8 or older.
**Database:** no new tables, migrations, deletions or seed data.

## What changes

- Browsers receive lightweight Server-Sent Events (SSE) invalidations when successful write actions change event feeds, Campus Moments, chat, notifications, profiles, administration or giveaway status.
- Each browser re-fetches the relevant data from the already permission-checked existing API endpoints. SSE includes only generic topic names and a revision counter; no message text, user email, account token or student content goes into the live stream.
- Newly created events and Quick Meetups, join counts, photo posts, photo likes, saved/waitlisted changes, and notification counts refresh automatically, including for guest visitors on public feeds.
- Active chats update upon messages and moderation changes without needing to reopen details. Existing grouped per-event chat notification behavior is preserved.
- Live updates do not close any open dialog or destroy unfinished event forms and chat drafts. Discover's event feed and Moment of the Day can refresh without re-rendering the entire page.
- A stream connection reconnects automatically; heartbeat and timed fallbacks cover proxy buffering, connectivity interruption and tab sleep. Existing 10-second chat and 45/60-second notification/event polling remain as safety nets.
- Connection cap 250 total, at most 4 sessions for each signed-in account, 40 for a guest shared IP; backpressure guards slow consumers. Live broadcasts coalesce writes for 160 ms and client re-fetches debounce for 200 ms.

## Deployment precautions

1. Verify the running version is 8.0.9. Create and verify a fresh live backup; keep an encrypted off-server copy and a source-code rollback archive.
2. Apply the v8.0.10 patch under `FindAUA/`, copying only the included files. Do not modify `.env`, the data directory or Docker volumes.
3. Rebuild and restart only the FindAUA container, preserving Caddy.
4. Check `node -p "require('./package.json').version"` returns 8.0.10, the home page references `8.0.10-live-sync`, `/api/health` gives HTTP 200, and Docker is healthy.
5. Verify `curl -N -H 'Accept: text/event-stream' --max-time 5 https://findaua.com/api/live` returns `event: ready`. This times out intentionally after five seconds because SSE stays open. Check from a normal browser on the public website as well; local direct-origin tests are blocked as configured.
6. In separate phones/browsers, test an event creation and a Campus Moment upload without refreshing; verify joined chat messages and the bell count update automatically. Test an interrupted connection and returning to a sleeping tab.

**Important:** This implementation assumes the currently deployed single Node.js FindAUA instance. If you later run multiple backend replicas, the in-memory event bus needs a shared publish/subscribe backend.
