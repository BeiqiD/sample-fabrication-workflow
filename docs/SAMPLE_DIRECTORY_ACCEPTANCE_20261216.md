# Sample discovery and the first process

## 2026-12-16 development check

This Phase 5F change covers the path from a directory to a sample, its first
process and the return to the original results. The implementation was checked
at `7d7a766` on development base `6ff6f47`. It uses the existing API, database
and access policy. There is no data migration.

- Directory links carry the committed query, page, filters and sort in the
  current navigation entry. Copied record URLs keep their existing form.
  Browser Back can restore the last selected row per directory in the current
  session. On return the list is read again. Focus moves only if the sample is
  present and the user has not focused another control.
- **Show all matches** keeps the search while revealing samples hidden by
  Processing status. **Clear filters** keeps the search and sort in Samples.
  **Clear search** keeps the other settings. A failed read offers a retry.
- The new sample form keeps the entire pasted code and shows the field to
  correct. Stored remains the default. Starting from an empty template picker
  takes the user to Settings and returns them to the sample after import.
  Starting from Settings opens the imported template. A process run still
  requires explicit structure confirmation.

## Evidence

The cloud workspace used Chromium 151 and an isolated Worker with signed
test requests, synthetic records, local D1 and R2, and all 25 migrations.
The checks below describe that environment only.

| Check | Observed result |
| --- | --- |
| Directory and form layouts | Five views at 320, 360, 390, 720, 721, 859, 860, 1024 and 1280 CSS pixels in light and dark modes. All 90 combinations fit the viewport, including a 200-character filter. |
| Long values | Both directories fit at six widths with a 100-character code, 200-character name and 500-character location. The empty picker also fit at seven widths in both themes. |
| Selection and return | With 85 matching samples, keyboard activation followed by browser Back or the in-app link focused the original row in both directories. The filtered second page survived a timeline visit, reload and first-process cancellation. |
| Interrupted reads | A controlled 503 on each directory in both themes offered a retry with the identical query and page. An interrupted family lookup recovered the available template on retry. |
| Creation | A 101-character code caused zero requests. A duplicate received 409. Correcting only the code created the sample with the original name and notes. |
| First process | A synthetic workbook import returned 201. The picker and comparison left zero runs. Explicit confirmation created one run. Leaving the importer without importing created none. |
| Unsaved edits | At 390, 720, 721, 859, 860 and 1280 pixels in both themes, Sample Cancel discarded only the draft. Project Stay retained the Markdown draft and explicit discard left no saved note. |
| Deployment rehearsal | A direct Settings import opened the accepted template. The browser verified a sample, comments, image, link, filtered return and ZIP contents across 101 tables. |

The signed [deployment rehearsal](../scripts/qa/phase5f/browser-deployment.mjs)
keeps the narrow-screen return and filter checks in Verify. Mounted tests also
exercise IME composition, stale reads, focus during a slow return and invalid
navigation state. These checks leave physical-device ergonomics, other browser
engines and authenticated use of the hosted development Worker for separate
acceptance.
