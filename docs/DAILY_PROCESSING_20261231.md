# Daily processing

Use **Processing** to pick up an experiment, review differences and prepare
a report. The tools work without an AI key or an MCP connection.

| Goal | Where to start |
| --- | --- |
| Get an unfinished note back | Reopen its sample or step and choose **Restore draft** |
| Return to the last step | **Processing → Resume last workspace** |
| Find blocked work | **Processing → Task overview → Blocked** |
| Review the displayed runs | **Tasks** or **Compare** above the processing grid |
| Write up the experiment | **Report** above the grid or under **Process runs** on a sample |

## Keep unsent text

When signed in, type in a sample note, an individual step comment or a
common comment. Look for **Draft text saved · This tab**. Reloading the
same tab lets you review the saved text. Choose **Restore draft**, finish
editing and submit with **Add note** on a sample or **Add** on a step.
Recovery never submits anything. **Discard saved draft** removes that copy.

- **Keep editing** returns to the unsent note. **Keep drafts and leave**
  appears when all unsent content in the view can be recovered. **Discard
  and leave** clears the current edits. **Review action** keeps notes intact
  if you cancel the action or it fails. Completing that action can discard
  the reviewed drafts.
- Images, files and links added as attachments are excluded from text
  recovery. Select them again after a reload. A browser can suppress the
  ordinary warning when a tab closes. Save attachments before leaving.
- To resume a common comment, reopen the same samples in the same order
  and the same runs. On its step, **Review draft** shows which samples to
  check. Restore requires the original targets. Check them yourself before
  submitting a common note.
- If a saved version changes elsewhere, review both tabs before continuing.
  If backup fails, keep your text in the open editor or copy it somewhere
  safe. An outstanding upload has separate retry controls.

### Storage and shared computers

The default copy uses this tab's session storage. For a trusted personal
browser, open **Draft recovery** and enable **Keep text after closing the
browser**. This moves this tab's copies to local storage. Turning the option
off moves the device copies back into the current tab. Conflicting copies
can prevent a move.

The app separates accounts by sign-in identity. Browser storage is plain
text. Anyone with access to that storage could read it. The browser may
restore a closed session or clear local data. There is no cross-device
sync. Copies expire after seven days and are cleaned up on use. Each
account can keep up to 48 copies per storage area, each holding up to
20,000 UTF-16 code units, subject to browser limits. A new draft cannot
evict an older valid one. Signing out alone does not guarantee erasure.

## Resume a workspace

The last active processing workspace in this browser is remembered for up
to seven days per signed-in account. Its bookmark contains the time, up to
eight sample and run IDs, and a step location. It excludes search terms,
form contents and batch selections. This bookmark is separate from draft
storage. **Forget** on the processing list removes the bookmark.

**Resume last workspace** loads fresh data. If the runs still match, the
grid returns to the last visited cell. Batch checkboxes start clear. If the
step or run has changed, review the message and choose a current step. If
a secondary sample is unavailable, retry or use **Open primary sample only**.

## Find open work

**Task overview** at `/processing?view=tasks` covers active process and
metrology runs. Search by sample code, sample title, run name, step or tool.
Counts reflect the search. Filter by **Blocked**, **In progress** or
**Pending**. Open a row to reach that step and use the back link to return
to the filtered list. **Refresh** updates the results.

Inside a workspace, **Tasks** searches the active runs already on screen.
A row takes you back to the corresponding step. The list excludes closed
runs, deleted records, replaced steps, completed work and skipped steps.
These are recorded step states. The list does not infer dependencies,
deadlines or assignments.

The authenticated `GET /api/processing-tasks` read uses the application's
existing sample access rules. It returns counts and a page of navigation
and display fields from a single query. It omits note bodies and media.
The default page size is 25 and the maximum is 100. There is no new write
route, database migration or provider configuration.

## Compare steps

Open **Compare** and use **Choose samples** to select columns without
changing the samples checked for common actions. With one sample, compare
recorded values with the plan and try **Plan changes only**. With several,
use **Differences only** or search the saved values. Expand a step to review
status, tools, parameters, results, deviations, state checks and saved
comments. Media differences use counts. Review the originals for detail.

Comparison uses current plan steps. Matching template steps share a logical
identity within a process family or a step ID from the same template version.
Ambiguous, additional and missing steps are shown separately. **Open step**
goes to the corresponding cell. A step outside the displayed grid can
require a change of workspace and the normal unsent-note check.

## Prepare a report

1. Choose **Report**. The grid initially selects the displayed runs. Add
   or remove any recorded runs from those samples, including earlier runs.
   For direct sample notes, start on the sample's **Process runs** panel.
2. Review the options for plan details, saved comments and images. **Prepare
   report** builds a document from the saved records available when you
   opened the dialog. Reopen it after refreshing to include newer work.
3. Add conclusions and edit the text. Use `#` through `####` for headings,
   `- ` for list items and the supplied `[[Figure 1]]` markers for images.
   **Preview report** shows the printable layout. Edits stay in the dialog
   and leave the original records unchanged.
4. **Download HTML** produces a self-contained page. Open it offline and
   print or save as PDF. **Download Markdown** gives a Markdown file, or a
   ZIP with `report.md` and a local images folder when figures are included.
   Check that the file arrived before closing. Treat it as a copy of your
   research data.

Images are off by default. Enabling them requests eligible diagrams and
photos through authenticated app media routes. The first 24 figure slots
are eligible, with limits of 4 MiB per image and 16 MiB in total. PNG,
JPEG, WebP and GIF are supported. Check captions for missing or oversized
figures. External links and other file attachments are never fetched into
the report. Report text is limited to 2,000,000 UTF-16 code units.

## Verification

The deployment browser rehearsal in
[`processing-review-browser.mjs`](../scripts/qa/phase5f/processing-review-browser.mjs)
uses a signed browser and an isolated Worker with synthetic data. The
development checks also exercise reload, cancellation, changed targets,
cross-tab updates, missing runs, task filtering, exact cell navigation
and offline exports. Browser viewport checks cover 320, 390 and 1280
pixels. They do not establish physical phone or hosted login behavior.

For a signed-in acceptance pass, use disposable samples with a blocked
step and a diagram. Leave a common note unsubmitted, return through
**Resume last workspace** and verify that all targets are clear. Check
only the original samples and restore the text. Compare two runs, open the
blocked task, then download a report with one figure and view it offline.
Repeat on a phone, including rotation with a draft open. Remove unwanted
drafts, bookmarks and downloaded copies when done.
