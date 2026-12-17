# FindAUA v7.6 — Administrator email privacy

Built on v7.5, retaining the user's edited text and all existing features.

## Change
- The administrator's visible **My Profile** card now says “FindAUA administrator” in place of their email address. Their public profile continues to show the red display name and Admin badge without an email address.
- Student profiles still display the student’s own email to that student.
- No modifications to login email, existing accounts, TOTP, registration, events, messaging, photos, ratings, administration, or deployment configuration.
- The public/member-facing `/api/users/:id` response and event responses are verified not to expose the administrator email. Guest requests to a private member profile are denied. The signed-in administrator can still retrieve their own login email in their **private** session, and the admin-only moderation interface retains necessary email addresses for account management.

## QA
- 69/69 automated tests passed including new regression tests covering administrator email privacy in student-facing API responses and UI.
- JavaScript syntax checked.
- No npm dependencies. Start locally with `START_HERE.cmd` and Node.js >= 22.13.

## Upgrade notes
Back up your existing `FindAUA/data` folder, extract v7.6 separately and copy `data` into the new project's `FindAUA` folder before launching. Avoid overwriting or deleting your existing database.

Real VPS / DNS / Cloudflare / mail-provider integrations still need configuration and verification before public launch.
