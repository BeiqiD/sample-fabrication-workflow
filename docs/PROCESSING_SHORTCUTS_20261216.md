# Processing shortcuts

## 2026-12-16 development check

The active run toolbar identifies the first unfinished grid row. If several
samples have an open step in the row, it names the first of those samples in
display order. The step count belongs to the named sample. Superseded steps
do not count. Done and skipped steps count towards position but are never
chosen. A blocked step stays visible.

**View step** brings that cell into focus. **Write note** opens its existing
individual comment field and preserves the draft. Neither button changes
batch selection, step state or the sample. The floating jump action remains
available for the nearest visible unfinished column in that row. Ctrl or
Command plus Enter submits an individual text comment through the existing
submission flow. Enter inserts a new line. The shortcut ignores key repeats,
IME composition and common comments.

## Browser evidence

The cloud workspace used Chromium 151, a signed, isolated Worker with 25
migrations, local D1 and R2, and synthetic records. The final browser check
ran at `7ef0226` on top of `557e37f`.

- At 320, 360, 390, 720, 721, 859, 860 and 1280 CSS pixels in both themes,
  the step received focus and the note field was visible at its center.
  A draft survived width and theme changes. A Chinese note submitted with
  Ctrl plus Enter appeared once after reload. Both step states stayed pending.
- A four-sample check finished the first step on three samples. The fourth
  column, with a 100-character code and a long Chinese title, remained the
  note target at seven widths in both themes. The step title and full code
  fit separately. Batch selection was unchanged.
- Canceling Sample edits and retaining or discarding a Project Markdown draft
  were checked at 390, 720, 721, 859, 860 and 1280 pixels in both themes.
- Mounted tests covered a blocked step, two existing drafts, a skipped and
  superseded step, a closed run and keyboard submission boundaries.

These checks do not cover Safari, hardware keyboards on phones, real IMEs,
screen readers or authenticated use on the hosted installation.
