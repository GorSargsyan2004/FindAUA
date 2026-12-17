# FindAUA 7.9 — Campus Events and Moments Refinement

Baseline: the exact v7.8 `FindAUA_v7_8_Campus_Moments_Button_Text` release. All unrelated design, event, signup, scheduling, monthly photo retention, security, and admin features are preserved.

## Changes

1. Campus Moments allows photo likes, but no new comments. Photo comment controls have been removed from the site and the old public/student comments APIs return 404. Historical comment records are retained privately in the existing database for safe cleanup and legacy admin moderation; no comments are displayed to students.
2. My Activities shows completed active activities in Past activities and excludes cancelled sessions. The saved list already excludes cancelled activities.
3. Quick Meetup event titles have a visible ⚡ in the feed, in addition to the existing Quick category marker.
4. Public and signed-in Discover events are sorted by creation time, most recently created first, with deterministic ID tie-breaking. Existing activity start times still appear on cards.
5. New and edited standard events and Quick Meetups support preset in-person locations: Library, Aquarium, Triangular Park, PAB, AUA Main, LAB, AUA Gym, Cafeteria. `Type yours...` remains the first option and shows a custom required input when chosen. Online is no longer offered; new online/virtual/Zoom-like locations are rejected by the server. Existing data is unchanged.
6. Discover's Where filter contains the same eight campus presets. Filtering is exact (trimmed, case-insensitive); free-text search still finds custom locations.
7. Campus Moments now displays upload date **and time** in Armenia local time.
8. The Admin Center's All Campus Moments photos section has a refresh control, improved loading error display, and a dedicated authenticated admin photo-image endpoint. Admins can browse hidden/reported photos without exposing them publicly.
9. Event attendee identities are available only to joined participants (including the event's host) from server event details. Visitors and unjoined users can see attendee counts, not names. The public feed no longer embeds member identities. This is verified by tests.
10. Photo owners can delete their photos directly from their gallery cards at any time, including when a photo is under review. Delete cleans up linked reports and media files.
11. Saved-event bookmarks now visibly fill blue while saved, including the details dialog, and return to their original state when removed.

## Security and preservation

* No existing user accounts, ratings, events, or site settings are reset.
* Existing monthly Campus Moments photo purge at midnight Armenia time remains enabled.
* Historical photo comments are not purged during migration, although their public/student API is disabled.
* Existing single-administrator setup is unchanged. This update does **not** create additional administrator accounts.
* The live database and uploaded JPEGs reside in the existing persistent Docker named volume. Do not delete or recreate that volume, move to a different Compose project name, or overwrite `.env`.

## Tests

`npm test` runs the complete suite sequentially to avoid flaky resource contention among concurrent integration servers. **76/76 tests passed** in the release environment (Node.js 22.16.0). New integration coverage verifies participant privacy, location filtering, newest-first ordering, disallowed comments, photo owner deletion including hidden photos, admin photo listing/image access, and UI controls.

Browser/manual QA is still recommended on both desktop and mobile after deployment. This ZIP is the application update, not a live server deployment.
