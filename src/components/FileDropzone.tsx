import { useEffect, useId, useRef, useState } from "react";

interface FileDropzoneProps {
  accept: string;
  file: File | null;
  label: string;
  hint?: string;
  compact?: boolean;
  disabled?: boolean;
  capture?: "user" | "environment";
  onFile: (file: File | null) => void;
}

export function FileDropzone({ accept, file, label, hint, compact = false, disabled = false, capture, onFile }: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const dragDepth = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const browseRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<File | null>(null);
  const hintId = useId();
  const nameId = useId();

  useEffect(() => {
    if (!file?.type.startsWith("image/")) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Parsing can disable the focused button. Give focus back only for the
  // same selection and only if the user hasn't moved to another control.
  useEffect(() => {
    if (disabled || !pendingFocus.current) return;
    const selected = pendingFocus.current;
    pendingFocus.current = null;
    if (selected === file && document.activeElement === document.body) {
      browseRef.current?.focus({ preventScroll: true });
    }
  }, [disabled, file]);

  function selectFile(next: File | null) {
    if (disabled) return;
    pendingFocus.current = document.activeElement === browseRef.current ? next : null;
    onFile(next);
  }

  function browse() {
    if (disabled || !inputRef.current) return;
    inputRef.current.value = "";
    inputRef.current.click();
  }

  return <div
    className={`file-dropzone${compact ? " compact" : ""}${dragging ? " dragging" : ""}${file ? " has-file" : ""}`}
    data-disabled={disabled || undefined}
    onDragEnter={(event) => { event.preventDefault(); if (!disabled) { dragDepth.current += 1; setDragging(true); } }}
    onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = disabled ? "none" : "copy"; }}
    onDragLeave={(event) => { event.preventDefault(); dragDepth.current -= 1; if (dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
    onDrop={(event) => {
      event.preventDefault(); dragDepth.current = 0; setDragging(false);
      selectFile(event.dataTransfer.files?.[0] ?? null);
    }}
  >
    <input ref={inputRef} type="file" hidden aria-label={label} accept={accept} capture={capture} disabled={disabled}
      onChange={(event) => selectFile(event.target.files?.[0] ?? null)} />
    {previewUrl && <img src={previewUrl} alt="Selected upload preview" />}
    <span className="file-drop-copy">
      <button ref={browseRef} type="button" className="file-drop-trigger" disabled={disabled} aria-disabled={disabled}
        aria-label={file ? `Replace ${file.name}` : undefined} aria-describedby={hintId} onClick={browse}>
        <strong id={nameId}>{file ? file.name : label}</strong>
      </button>
      <small id={hintId}>{file ? `${Math.max(1, Math.round(file.size / 1024))} KB${disabled ? "" : " · drop another file to replace"}` : hint || "Drop a file here or click to browse"}</small>
    </span>
    {file && <button type="button" className="text-button" disabled={disabled} aria-describedby={nameId}
      onClick={(event) => {
        event.stopPropagation();
        browseRef.current?.focus({ preventScroll: true });
        selectFile(null);
      }}>Remove</button>}
  </div>;
}
