# FindAUA v8.0.14 · Campus Moments Archive & Smooth Dialogs

Date: November 7, 2026. Source baseline: exact v8.0.13 complete release.

## Functional changes

1. Campus Moments subtitle now reads exactly: "Same people. Different stories. Share yours."
2. The Campus Moments gallery is now a permanent archive. The backend no longer deletes old-month JPEG files or related SQLite records during startup, API requests, or scheduled cleanup. Member and moderator deletion and reporting still work. Existing older photos may have been deleted by earlier versions; this update cannot restore missing files.
3. Existing Moment-of-the-Day votes remain frozen to the photo's posting day. The current monthly contest stays within the current Armenian month; older photos remain browseable. Users can like and unlike photos from **any** month, with no retroactive changes to previous voting results.
4. Normal students retain a three-photo-per-day limit, administrators retain their existing exemptions. The historical 100-photo and 100-MB-per-user lifetime caps are removed because permanently preserved photos would eventually block all future posts. The configurable total image-storage cap (`FINDAUA_MAX_PHOTO_GB`, default 4 GB) and minimum disk-free safeguards remain: new uploads stop safely if storage fills, without deleting photos.
5. On small screens, Campus Moments' Post a photo button is compact, left-aligned, and spaced apart from the subtitle.
6. The photo upload modal uses a custom labeled, keyboard-accessible photo chooser and shows the selected file name; native file validation and existing JPEG conversion/upload limits remain unchanged.
7. Completed-event detail modals no longer blur the page backdrop. Event chat first displays the newest 80 messages, with "Load earlier messages" to fetch older history in 80-message pages. Joined participants retain access to historical messages. This reduces initial render work for long chats; old messages are not deleted.
8. The notifications modal uses a dedicated contained scroll area and non-sticky header, without the costly blurred background.
9. Notifications have adjacent "Mark all as read" and "Clear all" buttons. Clear all requires confirmation and permanently removes notifications **only for the logged-in account** via `POST /api/notifications/clear`. No events, chats or photo content are deleted. Newly generated notifications still arrive.
10. This release retains v8.0.13 uniform photo card sizing and photo like/unlike UI fixes, plus the earlier v8.0.12 and v8.0.11 changes.

## Safety and deployment

- No new database tables or schema migration.
- The backend changes monthly photo retention, likes and notification removal. Back up SQLite **and** JPEG files; keep a validated encrypted off-server copy before deployment.
- Select an upgrade patch that matches the current live version: 8.0.11, 8.0.12 or 8.0.13. Do not use a mismatched patch.
- Copy only patched files, preserve `.env` and persistent Docker volume, rebuild and restart the `findaua` service.
- After restart check `package.json` version, `8.0.14-moments-history` asset suffix, health endpoint, Campus Moments gallery and notification/chats on actual devices.

## Validation

- Node.js regression: 122/122 passing on the source build.
- Browser Chromium mock tests at 320, 360, 390, 430, 768, 1024, 1440 pixels: no horizontal overflow, compact post button, selectable picker, notification panel scroll/clear, 80-message initial chat with older paging, no page errors.
- Local load: 200 test registrations, 50 concurrent active users, 50 chat writes, 50 photo uploads and 150 public reads; no failures.
- Tests use temporary databases and synthetic images, not user data. **Real-device FPS and live VPS have not been benchmarked in this release.**
