# FindAUA V4.1 — Project decisions and implementation

- Study and Social are the **only** two event categories. Navigation remains Discover, Campus Moments, My Activities, Profile.
- Event access choice: **Open** (one-click join/leave) or **Approval required** (host accepts/declines private pending requests, acceptance sends notification, rejection sends none).
- Event capacity choice: **Unlimited** (SQLite capacity 0) or **Limited** (2–100 participants, host included); existing open-session waitlist retained for capped events.
- Host can inspect participants and their 1–10 rating, view pending applicants, accept/decline, and remove a participant with reason. Removals notify affected members.
- Quick Meetups start within 24 hours and run up to 24 hours. Removed recurrence creation controls. Old repeated events remain for migrations.
- Main page no longer shows WELCOME TO FINDAUA. Study/Social access and size choices use large styled selection tiles.
- Footer text appears consistently after content, with a flex layout to keep it at the bottom on short pages. Repeated lower-page bear decorations removed; original bear remains in brand and hero.
- V4 originally passed 22 tests. V4.1 passes 27 tests including metadata and discovery filtering. The graphical browser still blocks localhost; desktop/mobile client interaction checks and local HTTP/API tests passed.
- Production launch blocked on actual email-ownership verification, attendance/ratings validation, privacy and moderation safeguards, HTTPS and backups.

## V4.1 enhancement decisions

We reviewed the university-event platform suggestions and kept the existing FindAUA product structure. Implemented: detailed optional Study fields, optional Social activity tags, search by course/topic/activity type, and date, location and availability filtering in Discover. Existing host approval and participant rules remain authoritative on the server. Postponed: new social/community tabs, follower networks, AI recommendations, native apps, recurring study series, and unrelated course/exam repositories.

### Pilot checks after technical validation

Before public launch, invite 15–25 AUA students to test the event creation and joining flow and ask what they already do today, not only whether they like the idea. Recruit a small group of real hosts. Measure weekly events, share of events with an attendee, successful attendance, and repeat participation. Actual student-email verification, in-person attendance confirmation for ratings, and administrator moderation remain public-launch prerequisites.
