# FindAUA v7.7: interaction/retention update

## Final user-visible changes
- Create Event and Anyone free? use matched hover and focus motion with reduced-motion support. No layout redesign.
- Only NEW registrations must use `name_surname@edu.aua.am` (letters and optional digits, exactly one underscore, lowercased server-side). Existing accounts retain their login email.
- Removed all student-facing Unverified/Verified labels and Profile email-verification controls. Admin role badges remain; no owner email is shown in the public profile. Removed obsolete signup email-verification API routes. Emailed one-time codes are still required for password recovery and session revocation.
- Campus Moments gallery resets on the first day of every month at 00:00 **Asia/Yerevan**. The server deletes prior-month photo records and JPEG files, their likes and comments, and associated reports. Cleanup runs at startup, per API request, and periodically. The previous day's winner is selected by likes across the complete prior-day gallery (tie: earliest upload, then ID). On the first day of the month there is no previous-day winner because prior-month photos are removed.
- Campus Moments now explains that photos are permanent-deleted at month change and encourages students to save a copy. Uploaded photos from the previous month are not accessible from member or public routes.
- More notifications: event hosts receive leave notices, event participants see new photo posts; the photo owner receives first-like and comment notices; a rating recipient gets a notification without knowing the reviewer. Existing messaging, joining, approvals, waitlists, updates, reports-to-admin, warnings, moderation and reminder notifications remain.

## Limits / deployment responsibilities
- `format-only` student registration can be abused with an email address someone does not own. Password reset needs a real email provider. Admin uses TOTP. Never describe email syntax checks as verification.
- Old photos may remain in **already-created backups** for their backup retention period. Scheduled encrypted offsite backups and monitoring need live server configuration.
- Local tests are not equivalent to a real VPS/Cloudflare security audit. See `LAUNCH_RUNBOOK.md` and `tests/`.
- To upgrade without losing existing students and photos, preserve the entire persistent `data` directory/volume and back it up first. Starting v7.7 may purge all photos from previous calendar months immediately.
