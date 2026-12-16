# Sample discovery and the first process

## 2026-12-16 development check

This Phase 5F change covers the path from a directory to a sample, its first
process and the return to the original results. The initial checks below ran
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
navigation state.

## Directory browser supplement

The [six-case directory check](../scripts/qa/phase5f/README.md) started from a
fresh, loopback-only Worker. In the first run on `72c3300`, the 390-pixel
cases passed. The desktop check matched both the Storage navigation heading
and the page title, then stopped. The original failure and shutdown results
were retained. The corrected check requires a level-one page heading and also
checks the sample link and its focus after browser Back.

On `b0580e5` the seeder made 56 requests for 51 distinct samples and their
verification. All six browser cases passed in 40.3 seconds. Four combinations
of 390 and 1280 pixels with light and dark themes covered read retries,
pagination, browser Back, Settings and export navigation without issuing
writes. Two more cases withheld the response to an accepted Project creation.
Each explicit retry reused the original input and resulted in exactly one
new Project. The browser observed 120 GET responses and two replay POST
responses. Two optional GET bodies were unavailable after navigation. All
required observations completed. The Worker closed normally. SQLite integrity,
foreign keys and attachment bytes passed after shutdown. The same six cases
and physical checks passed again on `21044bc` after the file chooser changes.

## File selection and accessibility

The shared file chooser now separates its native browse and remove buttons.
The hint describes the browse action. Inspected files can be replaced using
Enter or Space, and removing a file returns focus to the browse button.
After a read error the user can choose another file without starting an
upload. The parser now explains how to recover from unreadable archives.

At `21044bc`, Chromium checked 44 rendered states with axe-core 4.14.1 using
the WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags. After page transitions settled
there were no reported violations. The checks included status recovery, form
errors, the filtered list, the empty picker and the file chooser. Manual
review covered the names of the run buttons and decorative carets. The
thumbnail text has at least 5.03 to 1 contrast against both stripe colors
in both themes. Keyboard and drag/drop checks included replacing an invalid
file, removing a selection, and retaining focus after file inspection.

A separate headless Firefox 153 ESR check at `e9abdf2` exercised creation,
workbook import, cancellation before confirmation, revealing stored results,
return focus and long filters at seven widths in both themes. Firefox used
a disposable cloud profile with its content sandbox disabled for this
loopback-only test because the host refused user namespace setup. No
application or deployed security setting changed.

Physical phones, operating-system input methods, screen readers, Safari and
authenticated use of the hosted development Worker still need separate checks.
Automated checks alone do not establish accessibility conformance.
