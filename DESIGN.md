# Design Direction (Draft Without Direction)

Status: Draft without explicit brand direction from owner (`R-37`).
Design Read: Playable browser webcam target game for players and computer-vision learners, in a tactile court-and-marker instrument language.
Dials: `ENERGY 1 / RHYTHM 1 / MOTION 1`

## One-Line Decision Reasons (R-31)

- **Color palette**: Warm paper (`#F6F4EF`) and slate (`#121417`) bases reduce glare around live video while keeping one forest-green accent (`#166534` light / `#4ADE80` dark) tied directly to the original Python green target ring.
- **Theme toggle**: Both light and dark themes ship with a live toggle so players can match bright rooms or dim webcam lighting without losing contrast.
- **Layout**: The 4:3 tracking court is the single focal point on screen, paired with an adjacent instrument rail on desktop (`>= 1024px`), a two-column control deck on tablet (`640px` to `1023px`), and a stacked single-column flow on phones (`< 640px`).
- **Typography**: System humanist sans-serif (`Segoe UI`, `system-ui`, `-apple-system`, `sans-serif`) maximizes control legibility without external font blocking, while `tabular-nums` prevents score and coordinate numbers from shifting horizontally during live updates.
- **Spacing**: Compact fluid spacing (`clamp(0.75rem, 2vw, 1.5rem)`) keeps the live court and controls visible together without oversized hero padding, while maintaining at least `8px` between `44px` touch targets.
- **Border radius**: Panels use `8px` and interactive controls use `6px` to distinguish containers from clickable controls, reserving full circles strictly for the canvas target and fingertip rings.
- **Identity motif**: Four L-shaped corner registration ticks frame the tracking court and target readout, referencing optical camera calibration framing without adding a background grid.
- **Motion**: Motion is set to `MOTION 1` (instant control states plus an optional pause button for the live tracking loop, respecting `prefers-reduced-motion: reduce`).
