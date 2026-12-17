# Current release: FindAUA v6 security-hardened deployment candidate

This supersedes older versions. See `README.md`, `LAUNCH_RUNBOOK.md`, `RELEASE_SECURITY_QA.md`, and `LOAD_TEST_RESULTS.md`. Current default production registration is closed until real email verification and a unique TOTP-protected administrator have been configured.

---

# FindAUA Public Feed: final publish package

This edition removes the separate guest landing page. All visitors open the **existing Discover homepage** with real upcoming Study, Social, and Quick events, actual host/attendee names, and the Moment of the Day. They can browse Discover and Campus Moments, inspect session details, and view the public gallery and comments.

**Guests:** Sign in replaces Profile in the top-right corner. Joining/requesting, saving, creating events, uploading pictures, liking, commenting, blocking and other protected actions open the Sign in form. The form links to registration and Back to homepage. Active accounts still open their normal signed-in dashboard, with their existing features and permissions unchanged.

**Privacy:** Event titles, descriptions, locations, host names and joined participant names are now public. Emails, passwords, messages, pending requests, notifications and member-only account operations remain private. The public gallery only includes newly uploaded photos with explicit public-display consent. Photos submitted in older versions remain members-only unless they are separately consented for public display; do not silently expose old photos.

**Production:** Registrations are closed by default until email ownership verification is added. `FINDAUA_SIGNUP_MODE=format-only` is solely for a small testing pilot and does not verify AUA enrollment.

**Testing:** 40/40 automated tests passed, including read-only public API tests and guest login gating. An isolated Chromium UI test verified the feed, events, sign-in transition, Campus Moments, and mobile/desktop layout at 390 and 1365px. The test environment blocked direct localhost browser navigation, so no complete live-server browser walkthrough is claimed.
