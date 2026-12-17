# FindAUA V4.4 — simpler scheduling and dedicated Quick Meetups

Based on approved V4.3. All existing account, event, rating, photo, and session data retain their database structure.

- Removed **Difficulty** from the Study event creation/editing form. Existing event difficulty data is retained for backward compatibility, but no longer requested.
- Replaced both `datetime-local` widgets with separate **Starts on / Start time / Ends on / End time** fields. Dates use an ordinary compact date chooser; times are entered as straightforward 24-hour `HH:MM` text, e.g., `15:30`.
- Created a **separate Quick Meetup form** from the existing ⚡ Anyone free? button. It requests only a title, location, start/end date and time, join access, and participant capacity. No Study/Social choice, social activity type, description, or Quick checkbox appears.
- Quick meetups must start within **24 hours** and last **no more than 24 hours**, validated in the browser and on the server. For database compatibility, quick events retain `category='Social'` internally, but the public feed displays just the ⚡ Quick Meetup badge and a separate **⚡ Quick** Discover filter.
- Standard event creation remains Study or Social, with the same host controls, limited/unlimited participant options, and approval-required/open options.
- Improved mobile styling for event creation, the four Discover filters, scheduling, and Quick choices. At 320px, 390px, and desktop widths there is no page-level horizontal overflow in a separate simulated browser render.
- Existing quick events remain readable/editable, and previous V4.3 accounts and data can be copied using the `data` directory.

## Validation

- `npm test`: **32/32 passing**. The additional API test covers quick creation *without* a category or social metadata, editing and invalid scheduling; new markup tests cover form separation, date/time widgets and the Quick filter.
- `node --check` validates the client and server.
- Local HTTP health endpoint responded normally.
- Chromium rendered the interface with simulated authenticated data at 1440px, 390px and 320px. Full localhost page navigation was blocked by the browser environment; no claim is made that real multi-user workflows were click-tested in a browser.

## Before public launch

As in V4.3, AUA verification currently checks the email **format only**, not mailbox ownership. A production launch requires real email verification, operational moderation, reliable backups, and end-to-end testing on the deployment server.
