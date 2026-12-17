# FindAUA v7.5 — Unique Names and Official Administrator Identity

This is an additive update to v7.4. The supplied, user-edited `public/app.js` was used as the starting point. All user-edited copy from that file was preserved.

## Updates

- Display names must be unique across all students. The backend enforces uniqueness using a normalized `name_key`, a UNIQUE SQLite index, and helpful `409` errors for collisions. Names are compared after NFKC Unicode normalization, whitespace collapse, and case normalization.
- Certain names implying ownership of the platform (`FindAUA` and `Admin…`) are reserved for the real administrator. Display names do not grant permissions.
- Existing accounts are retained. At first startup, existing duplicate names get stable suffixes, e.g. `Existing Student (2)`, rather than deleting accounts. Preserve the old `data` directory and back it up before upgrading.
- The owner is identified by a server-supplied `moderator` role flag. Red name, tinted initials/avatar and an **Admin** badge are visible in student/member profiles, event cards, participant lists, event discussions, photo comments and Campus Moments. The staff label is not inferred from the display name.
- The administrator has no Verified/Unverified badge and no Verify Email button. Their profile has no personal rating and no rating-center section. Rating APIs deny both rating an admin and ratings submitted by an admin.
- `create-admin.mjs` creates a unique administrator display-name key for newly created accounts and removes ratings involving a newly assigned administrator. It retains the single-owner TOTP login model.
- No image processing dependency was reintroduced. Windows startup is unchanged: `START_HERE.cmd` with Node.js 22.13+.

## Checks performed

- 67/67 automated Node tests passed, including three newly added tests for unique names, admin identity/rating restrictions and migration from a database with duplicate names.
- The same 200-account / 50-active-user local load scenario passed, including messaging, photo uploads, and 150 guest requests.
- Isolated browser checks passed at widths 320, 390, 768, 1024, and 1440 for admin appearance, no admin rating controls, no overflow or uncaught JavaScript errors. Existing v7.4 profile and verification/admin browser checks also passed.
- Real Windows double-click, live VPS, SMTP/email delivery, and Cloudflare/TLS were not tested here.

## Existing accounts and photos

**Make a backup of your existing `FindAUA/data` directory before upgrade.** Extract the new ZIP separately, then copy your existing `data` directory into the new `FindAUA` directory before starting. Don't delete your prior installation until the new server and accounts work. Migration runs automatically on first startup; duplicates are renamed with a numeric suffix.

## Limitations

Uniqueness is enforced on normalized names, not on all visually confusable Unicode glyphs. The red Admin label is authoritative because it comes from the server role flag, rather than the display-name text. Email verification continues to indicate control of an `@edu.aua.am` inbox, not official enrollment.
