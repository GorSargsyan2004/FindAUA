# FindAUA v8.0.12 - Campus Moments Mobile and Past Activities

Baseline: 8.0.11; no database schema migration.

- Fix photo likes being incorrectly disabled after a live update: photos from the entire current Armenia calendar month remain likeable. Like again to unlike, protected against overlapping requests without a 700ms unlike delay.
- Make Campus Moments mobile heading, streak, description and upload button stack cleanly at widths <=550px.
- Display the full original proportions of photos rather than using fixed-height cover cropping; the existing JPEG upload preserves the input aspect ratio. Applies to Moments cards and the Discover featured photo.
- Add subtle permanent elevation to photo cards and a gentle hover motion, respecting reduced-motion settings.
- Remove save/bookmark controls from events that have already ended, including their detail dialog.
- Past Activities are listed for 30 days after completion, with a visible retention note; API excludes older completed events from My Activities. Past records, photos, ratings and messages are NOT physically deleted to avoid data loss.

QA: 114/114 automated tests and isolated Chromium browser tests at 320,360,390,430,768,1440px including like, like another, unlike interactions. No production deployment or mobile physical-device testing.

Deployment: Backup first; requires existing v8.0.11, install patch files and rebuild `findaua` Docker service. Never delete database volumes. Keep rollback source and encrypted offsite backup.
