import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FileDropzone } from "./components/FileDropzone";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("upload picker command ownership", () => {
  it.each(["Enter", " "])("keeps %s on Remove separate and restores focus without opening the chooser", (key) => {
    const browse = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const onFile = vi.fn();
    const { rerender } = render(<FileDropzone accept="text/csv" file={new File(["value"], "measurement.csv", { type: "text/csv" })}
      label="Choose file" onFile={onFile} />);
    const remove = screen.getByRole("button", { name: "Remove" });
    expect(remove.parentElement?.closest('button, [role="button"]')).toBeNull();
    expect(document.getElementById(remove.getAttribute("aria-describedby")!)?.textContent).toBe("measurement.csv");
    remove.focus();
    fireEvent.keyDown(remove, { key });
    expect(browse).not.toHaveBeenCalled();
    fireEvent.click(remove);
    expect(onFile).toHaveBeenCalledExactlyOnceWith(null);
    rerender(<FileDropzone accept="text/csv" file={null} label="Choose file" onFile={onFile} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Choose file" }));
    expect(browse).not.toHaveBeenCalled();
  });

  it("uses a native browse button, describes the accepted files and disables all controls together", () => {
    const browse = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const onFile = vi.fn();
    const { rerender } = render(<FileDropzone accept="text/csv" file={null} label="Choose file" hint="CSV only" onFile={onFile} />);
    const button = screen.getByRole("button", { name: "Choose file", description: "CSV only" });
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect(button.getAttribute("type")).toBe("button");
    const input = screen.getByLabelText("Choose file", { selector: "input" }) as HTMLInputElement;
    expect(input.hidden).toBe(true);
    expect(button.contains(input)).toBe(false);
    fireEvent.click(button);
    expect(browse).toHaveBeenCalledTimes(1);
    rerender(<FileDropzone accept="text/csv" file={new File(["value"], "measurement.csv", { type: "text/csv" })}
      label="Choose file" disabled onFile={onFile} />);
    const replace = screen.getByRole("button", { name: "Replace measurement.csv" });
    expect(input.disabled).toBe(true);
    expect(replace.matches(":disabled")).toBe(true);
    fireEvent.click(replace);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    fireEvent.drop(replace, { dataTransfer: { files: [new File(["other"], "other.csv")] } });
    expect(browse).toHaveBeenCalledTimes(1);
    expect(onFile).not.toHaveBeenCalled();
  });

  it("accepts a dropped file on the browse target without opening the chooser", () => {
    const browse = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const onFile = vi.fn();
    render(<FileDropzone compact accept="image/*" capture="environment" file={null} label="Add image" onFile={onFile} />);
    const file = new File(["pixel"], "preview.png", { type: "image/png" });
    fireEvent.drop(screen.getByRole("button", { name: "Add image" }), { dataTransfer: { files: [file] } });
    expect(screen.getByLabelText("Add image", { selector: "input" }).getAttribute("capture")).toBe("environment");
    expect(onFile).toHaveBeenCalledExactlyOnceWith(file);
    expect(browse).not.toHaveBeenCalled();
  });

  it.each([false, true])("restores the picker after parsing unless focus moved (moved=%s)", moved => {
    const file = new File(["value"], "measurement.csv", { type: "text/csv" });
    const renderPicker = (value: File | null, disabled = false) => <>
      <FileDropzone accept="text/csv" file={value} disabled={disabled} label="Choose file" onFile={vi.fn()} />
      <button type="button">Another control</button>
    </>;
    const { rerender } = render(renderPicker(null));
    const button = screen.getByRole("button", { name: "Choose file" });
    const other = screen.getByRole("button", { name: "Another control" });
    button.focus();
    fireEvent.change(screen.getByLabelText("Choose file", { selector: "input" }), { target: { files: [file] } });
    rerender(renderPicker(file, true));
    button.blur();
    if (moved) other.focus();
    rerender(renderPicker(file));
    expect(document.activeElement).toBe(moved ? other : screen.getByRole("button", { name: "Replace measurement.csv" }));
  });
});
