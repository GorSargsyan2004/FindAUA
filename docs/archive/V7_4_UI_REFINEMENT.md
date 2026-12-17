# FindAUA v7.4 — Profile UI refinement

Built on the full no-install v7.3 release. All event, messaging, photo, admin, and security features are unchanged.

- Removed the visible "Privacy policy" footer link everywhere it was rendered. The underlying informational `public/privacy.html` document remains available by direct address for transparency and future publication requirements.
- Replaced the loosely stacked email verification section in My Profile with a compact panel: status badge and Verify email button on one row.
- Replaced the two-line unconfirmed-email notice with: "Verified profiles are more trustworthy because the owner has confirmed access to an @edu.aua.am email address."
- Verified accounts display a compact "✓ Verified email" label and no redundant Verify email button.
- Removed the "Ratings appear immediately ..." disclaimer from other users' profile popup, without changing rating computation or visibility.
- Kept Unverified labels alongside names wherever they existed.

**Important:** Email verification confirms control of an `@edu.aua.am` inbox, *not* a determination of current student enrollment or official AUA endorsement.

## Verification
- `node --check public/app.js` passed.
- `node --test tests/*.test.mjs`: 64/64 passing, including a new v7.4 UI test.
- `python tests/browser-profile-v74.py`: isolated Chromium profile and member popup verified at 320, 390, 768, 1024, 1440px. No horizontal overflow or uncaught JavaScript exceptions. Privacy link absent, compact verification alignment checked, and rating disclaimer absent.
- `python tests/browser-verification-admin.py`: existing admin/registration responsive QA passed at 320, 390, 768, 1440px.

This is still a development package. Actual email delivery, Cloudflare, VPS HTTPS, off-server backups, and real production browser acceptance depend on Stage 3 setup.
