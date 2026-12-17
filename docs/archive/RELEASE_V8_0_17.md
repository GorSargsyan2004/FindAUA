# FindAUA 8.0.17 · Admin Center reliability fix

**Upgrade from v8.0.16 only.** No database migration. No changes to existing permissions, user data, photo storage, events, or live synchronization.

## Fixed
- Restored the missing `adminMemberRow` renderer which prevented Students from appearing after an otherwise successful API request.
- Admin Center accordion sections now request their data when opened, rather than fetching every collapsed moderation list on initial display.
- Any request or rendering failure is shown inside that section, together with a Retry action. Replaces silent `Promise.allSettled` error swallowing and perpetual “Loading…” placeholders.
- Continued to preserve expanded/collapsed state when the page rerenders. Opening a section later loads its content, including Photos, Event discussions, Events, Reports, Students, Audit history, Banned emails and Admin access.
- Removed the leftover Quick Meetup information line: “Joined participants are visible in event details to visitors and members. Pending join requests are private.” Visibility rules remain unchanged.

## Validation
- Full automated Node test suite: 133/133 passing.
- Browser tests at 320, 390, 768, and 1440px confirm Students renders real rows, moderation photos and messages show actions, all other sections finish loading, and a simulated HTTP 503 shows a Retry button that recovers.
- Existing v8.0.16 seven-width responsive compatibility checks pass.

## Production rollout
1. Confirm the current installed version is 8.0.16.
2. Take and validate a database + photo backup, and keep an encrypted off-server copy.
3. Verify the patch SHA-256 checksum, extract ZIP, overlay only the patch files.
4. Rebuild/restart the application container; verify `/api/health`, `/api/public/events` and `/api/public/moments`.
5. As an owner/moderator, expand Students and ensure real student rows appear; also test Photos and Event discussion messages and the Quick Meetup form.

Keep the v8.0.16 source rollback and the verified data backup until manual checks pass.
