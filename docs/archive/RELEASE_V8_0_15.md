# FindAUA v8.0.15 — Full-bleed photo cards and centered mobile upload

Baseline: **v8.0.14**. No database migration. No backend modifications.

- Campus Moments cards retain matching fixed-height image stages at every breakpoint but now use `object-fit: cover` to fill each stage edge-to-edge with no side bars. Tall and wide photos are center-cropped as needed without stretching.
- The Discover featured Moment photo also uses `object-fit: cover` for consistent appearance.
- On mobile (≤550 px), the compact `Post a photo` button is centered beneath the short description.
- All v8.0.14 behavior, data, retention, notifications, moderation and uploads remains intact.

Deployment: verify existing version **8.0.14**, back up and validate persistent data, retain an encrypted off-VPS copy, apply the v8.0.15 patch, rebuild/restart only the `findaua` service, confirm health, version, assets and mobile visual appearance.
