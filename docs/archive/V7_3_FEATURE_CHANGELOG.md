# FindAUA v7.3 — Student verification and administrator content moderation

## Students
- Standard student registration with `@edu.aua.am` creates a usable but **Unverified** account immediately. It is **not enrollment validation**.
- All Study, Social, Quick, chat, rating, and Campus Moment features remain available to unverified members.
- Users can request an eight-digit email code in Profile and confirm their address. Verified email ownership removes the Unverified label; it does not mean official AUA identity or enrollment verification.
- Password recovery remains an emailed eight-digit code and revokes older sessions. If the mail service is not configured, verification and recovery cannot send codes.
- The sign-in page has no visible administrator option. The unique site administrator signs in with the same form, then sees a second-step authenticator prompt only **after** successfully entering the password. Backend authorization is unchanged.
- Registration no longer has the large public-names acknowledgement checkbox. Event participant names remain public under the privacy policy, and photo-publication consent remains mandatory.

## Administrator
- Students can now report specific event-discussion messages and photo comments (alongside the existing event, account and photo reporting). Reports appear in the protected Admin Center with the relevant text and a removal action.
- Admin Center shows all uploaded Campus Moment photos, event-group discussion messages, and photo comments, including search and pagination.
- Admin can temporarily suspend a student from creating photos, group messages and comments, independently of existing event-creation restrictions.
- Admin may permanently remove any photo/message/comment with a written reason; the affected author receives a notification; an audit record is stored.
- Reports can result in photo removal. Existing account deletion, user/event restrictions, warnings, ratings moderation and event removal are retained.
- Administrator access is enforced by the server, not by hiding interface links.
- Do not advertise FindAUA as fully private from its administrator: event-group chats and photo comments are accessible for moderation. The privacy page describes this.

## Startup and deployment
- Zero runtime npm dependencies. Use `START_HERE.cmd` or `node server.mjs` with Node 22.13+.
- To accept signups on the real server set `FINDAUA_SIGNUP_MODE=verified` (optional verification flow) after configuring the real mail provider for email confirmation and forgot-password recovery.
- Never publish without mail delivery, administrator TOTP setup, Cloudflare/VPS setup, tested backups, and monitoring.
