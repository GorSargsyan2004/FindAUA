# FindAUA v8.0.13: Consistent Campus Moments cards and like cursor fix

Baseline: v8.0.12. No database or API changes.

- Campus Moments image stages have equal heights on desktop/tablet/mobile, regardless of portrait, square or landscape orientation; full photo remains visible via `object-fit:contain` (no cropping). Portrait/landscape photos may have neutral side or top bands, intentionally.
- Campus Moments cards stretch to equal height within each grid row, and the action footer remains aligned at the bottom.
- Removed the prohibited/blocked cursor on moment like buttons even when disabled during a pending request. Duplicate write requests remain guarded.
- After liking or unliking, update the count/heart in place instead of rerendering the entire gallery, preserving decoded images and scroll position. Other connected clients still receive live updates.
- Responsive heights: 280px desktop, 245px tablet, 300px phones, 260px on very narrow phones. Image proportions are preserved.

Deployment: Back up before installation. Requires existing v8.0.12, replace changed files and rebuild `findaua` container. No persistent volume changes. Keep rollback and encrypted off-server backup.
