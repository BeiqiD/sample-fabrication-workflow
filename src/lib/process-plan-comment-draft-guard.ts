const DISCARD_MESSAGE = "Discard this unfinished common comment? Unsent text and attachments will be lost. Check any pending uploads before submitting again.";

export function canCloseCommonComment(editor: ParentNode) {
  return !editor.querySelector("[data-unsent-note], .local-submission-list") || window.confirm(DISCARD_MESSAGE);
}

// The acknowledged submission is still listed while its refresh is finishing.
// Keep the editor open for a new draft or another outstanding submission.
export function commonCommentCanFinish(editor: ParentNode) {
  return !editor.querySelector("[data-unsent-note]") && editor.querySelectorAll(".local-submission-list > article").length <= 1;
}
