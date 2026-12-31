# Sample and processing notes

**Update, 2026-12-31.** See [daily processing](./DAILY_PROCESSING_20261231.md)
for current behavior. Signed-in editors now keep a browser copy of unsent
note text. **Review action** preserves drafts if you cancel or the action
fails. The following check describes the earlier warning-only version.

## 2026-12-21 development check

On a sample or in a processing grid, **Keep editing** returns to an unsent note.
Escape and the backdrop have the same effect. **Discard and leave** continues
the original navigation. This includes browser Back and Forward, changing runs
and adding or removing visible samples. Moving to a source within the same
view does not prompt. The warning covers text, picked files, prepared links
and partially entered links, including a draft inserted from the assistant.

Starting a run or metrology record, changing the plan, finishing or deleting
a run and deleting a sample can replace an editor. With a draft present, the
app asks before opening those controls. **Discard and continue** clears the
unsent fields immediately, even if the next dialog is canceled. The usual
confirmation is still required for the operation itself. While a note is
being prepared, return to the editor and retry once preparation finishes.

A shared comment uses the same editor in the grid and the phone dialog.
Switching rows or closing an unfinished shared comment asks for confirmation.
With no targets checked, a draft remains available and **Add** is disabled.
A delayed acknowledgement cannot close a subsequent draft.

Unsent content stays in the open editor. There is no new draft storage,
automatic submission or model request. Existing submitted requests retain
their separate retry and recovery behavior. Reloading or closing the tab
asks the browser for its native warning while a draft is present. A browser
can suppress that warning. Forced closure or a crash can still lose a draft.

## Eight-sample comparison

The cloud workspace ran Chromium 151 against the built Worker with local
Access signatures, 25 migrations, isolated D1 and R2 and synthetic data.
The comparison used development `973f9ce` and implementation `802c57d`.
It counts processing-detail GETs and decoded response bytes after each
action, excluding setup, verification and other endpoints.

| Action | Earlier GETs | Current GETs | Earlier bytes | Current bytes |
| --- | ---: | ---: | ---: | ---: |
| Open eight samples | 8 | 8 | 29,172 | 29,172 |
| Select three | 0 | 0 | 0 | 0 |
| Add a note in column 5 | 8 | 1 | 29,512 | 4,430 |
| Mark column 6 Done | 8 | 1 | 29,546 | 3,616 |
| Verify the state of column 7 | 8 | 1 | 30,684 | 4,720 |
| Add a shared note at 1280 px | 8 | 3 | 31,779 | 11,849 |
| Add a shared note at 390 px | 8 | 3 | 32,874 | 12,944 |
| Confirm three steps as Done | 3 | 3 | 13,046 | 13,046 |

The five changed actions fell from 40 reads to 9 and from 154,395 to
37,559 response bytes. Write counts stayed the same. API readback showed
five completed first steps, three pending, the two shared comments on each
of the first three samples and one individual comment on the fifth. All
eight samples retained both planned steps. The checkbox selection and an
unsent draft in the eighth column survived. These are fixture measurements,
with no estimate of hosted latency.

Refresh uses the targets captured at submission. A later checkbox change
cannot redirect a refresh. Missing targets or an incomplete cache use the
full read. Outstanding refreshes still include samples with unresolved
changes. Group completion already had [scoped reads](./PHASE_5F_RETRY_GROUP_MOTION_ACCEPTANCE.md).

## Verification and limits

- The earlier build lost both a sample note and an individual step note
  after leaving and returning. A shared comment also disappeared at the
  720/721 px transition. At `8416ebf`, finishing a run still removed a draft
  without a note warning. That case prompted the additional action checks.
- At 320, 360, 390, 720, 721, 859, 860 and 1280 CSS pixels in light and dark
  themes, the sample and individual step warnings kept both buttons reachable.
  The 32 cases checked initial focus, background locking and return to the
  editor. Twelve scoped axe checks reported no violations. Tab traversal,
  dismissing a real reload prompt, discarding and column removal were exercised.
- At 390 and 1280 px, backward and forward navigation both supported keeping
  and discarding. Six sample and run controls warned before changes. The
  original finish and delete confirmations still appeared after discarding.
  Canceling left the sample and run intact. These checks issued no writes.
- Seven layout changes preserved the shared editor node, text and link.
  The zero-selection check verified that the visible draft could be sent
  only after reselecting a sample. Sample Edit/Cancel and Project Markdown
  draft behavior each passed at six widths in both themes.
- Rapid navigation and resizing closed responses from the local test
  proxy in early combined runs. The repeat waited for directory requests
  and layout-dependent reads before moving on, and checked proxy errors.
  The production code and request timeouts stayed unchanged.
- Type checking, 245 related mounted cases and 44 style and layout checks
  passed. The deployment rehearsal checked leaving an unsent sample note
  after closing the assistant, with no provider call. It verified matching
  build fingerprints before and after the Wrangler dry run.

The checks cover a Chromium viewport matrix. Physical phones, Safari, actual
input methods, assistive technology, a signed-in hosted session and a live
model connection remain outside this check.
