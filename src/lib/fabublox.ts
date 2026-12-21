import JSZip from "jszip";
import type {
  FabubloxImportPreview,
  FabubloxSection,
  FabubloxStep,
  ImportWarning,
  ParsedFabubloxImage,
} from "../../shared/types";
import { normalizeSectionName } from "./template-sections";
import {
  detectFabuBloxFormat, FABUBLOX_HEADER_ALIASES as HEADER_ALIASES,
  fabubloxCell, normalizeFabuBloxLabel as normalizeHeader,
  type FabubloxColumnKey as ColumnKey, type FabubloxColumnMap as ColumnMap,
} from "./fabublox-formats";

const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function findHeader(rows: unknown[][]) {
  let best = { row: -1, columns: {} as ColumnMap, score: 0 };
  rows.slice(0, 20).forEach((row, rowIndex) => {
    const columns: ColumnMap = {};
    row.forEach((cell, columnIndex) => {
      const label = normalizeHeader(cell);
      for (const [key, aliases] of Object.entries(HEADER_ALIASES) as Array<[ColumnKey, readonly string[]]>) {
        if (aliases.includes(label) && columns[key] === undefined) columns[key] = columnIndex;
      }
    });
    const score = Object.keys(columns).length;
    if (score > best.score) best = { row: rowIndex, columns, score };
  });
  return best;
}

function text(value: unknown) {
  const result = String(value ?? "").trim();
  return result || null;
}

function xml(text: string) {
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.getElementsByTagName("parsererror").length) throw new Error("Invalid OOXML XML part");
  return document;
}

function elements(root: Document | Element, localName: string): Element[] {
  return Array.from(root.getElementsByTagNameNS("*", localName));
}

function attribute(element: Element, localName: string) {
  if (localName === "id") return element.getAttributeNS(REL_NS, "id") ?? element.getAttribute("r:id") ?? element.getAttribute("id");
  for (const item of Array.from(element.attributes)) if (item.localName === localName) return item.value;
  return null;
}

function childText(root: Element, localName: string) {
  return elements(root, localName)[0]?.textContent?.trim() ?? "";
}

function dirname(path: string) {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

function resolvePart(basePart: string, target: string) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = `${dirname(basePart)}${target}`.split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop(); else resolved.push(part);
  }
  return resolved.join("/");
}

function relationshipsPath(part: string) {
  const slash = part.lastIndexOf("/");
  return `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`;
}

async function relationshipMap(zip: JSZip, relsPart: string, sourcePart: string) {
  const entry = zip.file(relsPart);
  if (!entry) return new Map<string, string>();
  const document = xml(await entry.async("text"));
  return new Map(elements(document, "Relationship").flatMap((relationship) => {
    const id = relationship.getAttribute("Id");
    const target = relationship.getAttribute("Target");
    return id && target ? [[id, resolvePart(sourcePart, target)]] : [];
  }));
}

function pngDimensions(data: Uint8Array) {
  if (data.length < 24 || data[0] !== 137 || data[1] !== 80 || data[2] !== 78 || data[3] !== 71) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function mimeType(part: string) {
  const extension = part.split(".").pop()?.toLowerCase();
  return ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", tif: "image/tiff", tiff: "image/tiff" } as Record<string, string>)[extension || ""] || "application/octet-stream";
}

async function sha256(buffer: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const workbookPart = "xl/workbook.xml";

async function workbookDocument(zip: JSZip) {
  const workbookEntry = zip.file(workbookPart);
  if (!workbookEntry) throw new Error("This file is missing the Excel workbook. Choose a fresh .xlsx export from FabuBlox.");
  return xml(await workbookEntry.async("text"));
}

async function locateWorksheetPart(zip: JSZip, workbook: Document, sheetName: string) {
  const sheet = elements(workbook, "sheet").find((item) => item.getAttribute("name") === sheetName);
  const relationshipId = sheet ? attribute(sheet, "id") : null;
  if (!relationshipId) throw new Error(`Could not resolve worksheet ${sheetName}`);
  const rels = await relationshipMap(zip, relationshipsPath(workbookPart), workbookPart);
  const part = rels.get(relationshipId);
  if (!part) throw new Error(`Missing worksheet relationship ${relationshipId}`);
  return part;
}

function worksheetNames(workbook: Document) {
  return elements(workbook, "sheet").map((sheet) => sheet.getAttribute("name")?.trim()).filter((name): name is string => Boolean(name));
}

async function sharedStrings(zip: JSZip) {
  const entry = zip.file("xl/sharedStrings.xml");
  if (!entry) return [];
  const document = xml(await entry.async("text"));
  return elements(document, "si").map((item) => elements(item, "t").map((part) => part.textContent ?? "").join(""));
}

function columnIndex(reference: string | null) {
  const letters = reference?.match(/^([A-Z]+)\d+$/i)?.[1]?.toUpperCase();
  if (!letters) return null;
  return [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

function inlineString(cell: Element) {
  const container = elements(cell, "is")[0];
  return container ? elements(container, "t").map((part) => part.textContent ?? "").join("") : "";
}

async function worksheetRows(zip: JSZip, worksheetPart: string, strings: string[]) {
  const entry = zip.file(worksheetPart);
  if (!entry) throw new Error(`Missing worksheet part ${worksheetPart}`);
  const document = xml(await entry.async("text"));
  const rows: unknown[][] = [];
  let fallbackRow = 0;
  let cellCount = 0;
  for (const row of elements(document, "row")) {
    const declaredRow = Number(row.getAttribute("r"));
    const rowIndex = Number.isInteger(declaredRow) && declaredRow > 0 ? declaredRow - 1 : fallbackRow;
    fallbackRow = rowIndex + 1;
    const values = rows[rowIndex] ?? [];
    let fallbackColumn = 0;
    for (const cell of elements(row, "c")) {
      cellCount += 1;
      if (cellCount > 100_000) throw new Error("Worksheet contains too many cells");
      const declaredColumn = columnIndex(cell.getAttribute("r"));
      const column = declaredColumn ?? fallbackColumn;
      fallbackColumn = column + 1;
      const kind = cell.getAttribute("t");
      const raw = elements(cell, "v")[0]?.textContent ?? "";
      let value: unknown = null;
      if (kind === "s") value = strings[Number(raw)] ?? "";
      else if (kind === "inlineStr") value = inlineString(cell);
      else if (kind === "b") value = raw === "1";
      else if (kind === "str" || kind === "d" || kind === "e") value = raw;
      else if (raw !== "") value = Number.isFinite(Number(raw)) ? Number(raw) : raw;
      values[column] = value;
    }
    rows[rowIndex] = values;
  }
  return rows;
}

async function extractDrawings(zip: JSZip, worksheetPart: string): Promise<ParsedFabubloxImage[]> {
  const worksheetEntry = zip.file(worksheetPart);
  if (!worksheetEntry) throw new Error(`Missing worksheet part ${worksheetPart}`);
  const worksheet = xml(await worksheetEntry.async("text"));
  const drawingElement = elements(worksheet, "drawing")[0];
  const drawingRelationshipId = drawingElement ? attribute(drawingElement, "id") : null;
  if (!drawingRelationshipId) return [];
  const worksheetRels = await relationshipMap(zip, relationshipsPath(worksheetPart), worksheetPart);
  const drawingPart = worksheetRels.get(drawingRelationshipId);
  if (!drawingPart) throw new Error(`Missing drawing relationship ${drawingRelationshipId}`);
  const drawingEntry = zip.file(drawingPart);
  if (!drawingEntry) throw new Error(`Missing drawing part ${drawingPart}`);
  const drawing = xml(await drawingEntry.async("text"));
  const drawingRels = await relationshipMap(zip, relationshipsPath(drawingPart), drawingPart);
  const anchors = Array.from(drawing.documentElement.childNodes).filter((node) => {
    const name = (node as Element).localName;
    return name === "oneCellAnchor" || name === "twoCellAnchor";
  }) as Element[];
  const results: ParsedFabubloxImage[] = [];
  for (const [index, anchorElement] of anchors.entries()) {
    const from = elements(anchorElement, "from")[0];
    const blip = elements(anchorElement, "blip")[0];
    const relationshipId = blip ? attribute(blip, "embed") : null;
    const sourcePart = relationshipId ? drawingRels.get(relationshipId) : null;
    if (!from || !relationshipId || !sourcePart) throw new Error(`Unresolved drawing anchor ${index + 1}`);
    const media = zip.file(sourcePart);
    if (!media) throw new Error(`Drawing relationship points to missing media ${sourcePart}`);
    const data = await media.async("uint8array");
    const dimensions = pngDimensions(data);
    results.push({
      localId: `image-${index + 1}`,
      sourcePart,
      mimeType: mimeType(sourcePart),
      widthPx: dimensions?.width ?? null,
      heightPx: dimensions?.height ?? null,
      anchor: {
        row: Number(childText(from, "row")),
        col: Number(childText(from, "col")),
        rowOffsetEmu: Number(childText(from, "rowOff")) || undefined,
        colOffsetEmu: Number(childText(from, "colOff")) || undefined,
      },
      assignedStepLocalId: null,
      data,
    });
  }
  return results;
}

function parseRows(rows: unknown[][], headerRow: number, columns: ColumnMap, format: ReturnType<typeof detectFabuBloxFormat>) {
  const sections: FabubloxSection[] = [];
  const steps: FabubloxStep[] = [];
  const warnings: ImportWarning[] = [];
  const seenStepNumbers = new Set<string>();
  let currentSection: string | null = null;
  const headerLabels = rows[headerRow].map((value, index) => text(value) || `Column ${index + 1}`);

  for (let rowIndex = headerRow + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] || [];
    const stepNumber = columns.stepNumber === undefined ? null : text(row[columns.stepNumber]);
    const stepName = columns.stepName === undefined ? null : text(row[columns.stepName]);
    const anyText = row.map(text).find(Boolean) ?? null;
    const looksLikeSection = !stepName && Boolean(stepNumber) && !/^\d+(?:\.\d+)*$/.test(stepNumber!);
    if ((!stepNumber && !stepName) || looksLikeSection) {
      if (anyText) {
        currentSection = normalizeSectionName(anyText);
        if (currentSection) {
          sections.push({ localId: `section-${sections.length + 1}`, sourceRow: rowIndex + 1, name: currentSection });
        }
      }
      continue;
    }
    if (!stepName) {
      warnings.push({ code: "missing_step_name", message: `Step row ${rowIndex + 1} has no step name`, sourceRow: rowIndex + 1 });
      continue;
    }
    if (stepNumber && seenStepNumbers.has(stepNumber)) warnings.push({ code: "duplicate_step_number", message: `Duplicate step number ${stepNumber}`, sourceRow: rowIndex + 1 });
    if (stepNumber) seenStepNumbers.add(stepNumber);
    const rawCells: Record<string, unknown> = {};
    row.forEach((value, columnIndex) => { if (value !== null && value !== undefined && value !== "") rawCells[headerLabels[columnIndex] || `Column ${columnIndex + 1}`] = value; });
    const processParameters = columns.parameters === undefined ? null : text(row[columns.parameters]);
    const toolParameters = columns.toolParameters === undefined ? null : text(row[columns.toolParameters]);
    // Names participate in persistent workflow step matching. A capability is
    // source metadata, not an automatic rename of an existing recipe step.
    if (/^[-–—]+$/.test(stepName)) warnings.push({
      code: "placeholder_step_name", message: `Row ${rowIndex + 1} has a placeholder step name. Its original name and capability fields are retained so existing workflow step identities do not change.`, sourceRow: rowIndex + 1,
    });
    steps.push({
      localId: `step-${steps.length + 1}`,
      sourceRow: rowIndex + 1,
      position: steps.length,
      stepNumber,
      sectionName: currentSection,
      name: stepName,
      toolName: columns.toolName === undefined ? null : text(row[columns.toolName]),
      parametersText: format.separateToolParameters && toolParameters
        ? [processParameters, `Tool parameters:\n${toolParameters}`].filter(Boolean).join("\n\n")
        : processParameters,
      commentsText: columns.comments === undefined ? null : text(row[columns.comments]),
      imageIds: [],
      rawCells,
    });
  }
  return { sections, steps, warnings };
}

function substrateSheetMetadata(rows: unknown[][], sourceName: string): Record<string, unknown> | null {
  // The auxiliary sheet enriches an explicitly identified substrate; it never
  // supplies or guesses the initial role on its own.
  const title = text(rows[0]?.[0]);
  if (normalizeHeader(title) !== normalizeHeader(sourceName)) return null;
  const result: Record<string, unknown> = {};
  const layerHeader = rows.findIndex(row => {
    const labels = (row ?? []).map(normalizeHeader);
    return labels.includes("layer") && labels.includes("material") && labels.includes("thickness");
  });
  rows.slice(1, layerHeader < 0 ? rows.length : layerHeader).forEach(row => {
    if (!row) return;
    const label = text(row[0]);
    const value = row.slice(1).map(text).filter(Boolean).join(" · ");
    if (label && value) result[`Substrate ${normalizeHeader(label) === "description" ? "description" : label}`] = value;
  });
  if (layerHeader >= 0) {
    const layers = rows.slice(layerHeader + 1).flatMap(row => {
      const values = (row ?? []).map(text);
      return values.some(Boolean) ? [values.map(value => value ?? "").join(" | ")] : [];
    });
    if (layers.length) {
      result["Substrate layer columns"] = rows[layerHeader].map(text).map(value => value ?? "").join(" | ");
      result["Substrate layers"] = layers.join("\n");
    }
  }
  return result;
}

export async function parseFabuBloxWorkbook(file: File): Promise<FabubloxImportPreview> {
  if (file.size > 50 * 1024 * 1024) throw new Error("Workbook is larger than the 50 MB import limit");
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer).catch((cause: unknown) => {
    throw new Error("Choose an unencrypted .xlsx file or export a fresh copy from FabuBlox.", { cause });
  });
  const strings = await sharedStrings(zip);
  const workbook = await workbookDocument(zip);
  const candidates = await Promise.all(worksheetNames(workbook).map(async (sheetName) => {
    const worksheetPart = await locateWorksheetPart(zip, workbook, sheetName);
    const rows = await worksheetRows(zip, worksheetPart, strings);
    return { sheetName, worksheetPart, rows, header: findHeader(rows) };
  }));
  candidates.sort((a, b) => b.header.score - a.header.score);
  const selected = candidates[0];
  if (!selected || selected.header.score < 2) throw new Error("No FabuBlox sheet with Step # / Step Name headers was found");

  const warnings: ImportWarning[] = [];
  for (const required of ["stepNumber", "stepName"] as ColumnKey[]) if (selected.header.columns[required] === undefined) warnings.push({ code: "missing_header", message: `Missing header: ${HEADER_ALIASES[required][0]}` });
  const format = detectFabuBloxFormat(selected.rows[selected.header.row], selected.header.columns);
  const parsedRows = parseRows(selected.rows, selected.header.row, selected.header.columns, format);
  warnings.push(...parsedRows.warnings);

  const images = await extractDrawings(zip, selected.worksheetPart);
  const layerColumn = format.imageColumn(selected.rows[selected.header.row], selected.header.columns);
  for (const image of images) {
    const step = parsedRows.steps.find((candidate) => candidate.sourceRow === image.anchor.row + 1);
    if (step) {
      image.assignedStepLocalId = step.localId;
      step.imageIds.push(image.localId);
    }
  }
  const substrateCandidates = parsedRows.steps.filter(step => format.initialSubstrate(step));
  const initialSubstrateSource = substrateCandidates.length === 1 ? substrateCandidates[0] : null;
  const initialStateImageIds = initialSubstrateSource?.imageIds.filter((id) => {
    const image = images.find((candidate) => candidate.localId === id);
    return image && layerColumn !== null && image.anchor.col === layerColumn;
  }) ?? [];
  let initialSubstrateStep = initialSubstrateSource
    ? { ...initialSubstrateSource, imageIds: initialStateImageIds }
    : null;
  if (initialSubstrateStep && format.normalizeInitialRole) {
    initialSubstrateStep = {
      ...initialSubstrateStep,
      stepNumber: "0",
      name: "Substrate Stack",
      rawCells: {
        ...initialSubstrateStep.rawCells,
        "Source substrate name": initialSubstrateSource!.name,
        "Source step number": initialSubstrateSource!.stepNumber,
      },
    };
    const substrateSheets = candidates.filter(candidate => candidate !== selected
      && format.substrateSheetNames.includes(normalizeHeader(candidate.sheetName)));
    if (substrateSheets.length === 1) {
      const metadata = substrateSheetMetadata(substrateSheets[0].rows, initialSubstrateSource!.name);
      if (metadata) initialSubstrateStep.rawCells = {
        ...metadata, "Source substrate sheet": substrateSheets[0].sheetName,
        // Flow values (including preserved extension columns on conversion)
        // remain authoritative when the same property already exists.
        ...initialSubstrateStep.rawCells,
      };
      else warnings.push({ code: "substrate_metadata_mismatch", message: "The Substrate sheet names a different substrate. Its metadata was not merged into the initial state." });
    }
  }
  if (!initialSubstrateSource) {
    warnings.push({
      code: substrateCandidates.length > 1 ? "ambiguous_initial_substrate_step" : "missing_initial_substrate_step",
      message: substrateCandidates.length > 1
        ? "More than one initial substrate definition was found; the initial substrate was not inferred."
        : format.missingSubstrateMessage,
    });
  } else {
    if (parsedRows.steps[0]?.localId !== initialSubstrateSource.localId) {
      warnings.push({
        code: "misplaced_initial_substrate_step",
        message: "The initial substrate is not the first process row; it was imported as the initial substrate and removed from executable steps.",
        sourceRow: initialSubstrateSource.sourceRow,
      });
    }
    if (!initialStateImageIds.length) {
      warnings.push({
        code: "initial_substrate_missing_diagram",
        message: "Step 0: Substrate Stack was detected, but no diagram was found on its row.",
        sourceRow: initialSubstrateSource.sourceRow,
      });
    }
  }
  const executableSteps = parsedRows.steps
    .filter((step) => step.localId !== initialSubstrateSource?.localId)
    .map((step, position) => ({ ...step, position }));
  const metrologyRows = executableSteps.filter(step => normalizeHeader(fabubloxCell(step.rawCells, "Capability Type")) === "metrology");
  if (metrologyRows.length) warnings.push({
    code: "metrology_rows_retained",
    message: `${metrologyRows.length} metrology-labelled row(s) are retained in the ordered process plan with their original capability fields. This workbook import does not create separate Metrology templates or records.`,
  });
  const initialStateImageSet = new Set(initialStateImageIds);
  const unassignedImageIds = images
    .filter((image) => !image.assignedStepLocalId && !initialStateImageSet.has(image.localId))
    .map((image) => image.localId);
  if (unassignedImageIds.length) warnings.push({ code: "unassigned_images", message: `${unassignedImageIds.length} image(s) could not be assigned by anchor row` });
  for (const step of parsedRows.steps) if (step.imageIds.length > 1) warnings.push({ code: "multiple_images", message: `Step ${step.stepNumber ?? step.position} has multiple images`, sourceRow: step.sourceRow });
  for (const image of images) if (layerColumn !== null && image.anchor.col !== layerColumn) warnings.push({ code: "image_outside_layer_column", message: `${image.localId} is anchored outside the detected diagram column`, sourceRow: image.anchor.row + 1 });

  return {
    schemaVersion: 2,
    title: selected.sheetName,
    source: { fileName: file.name, fileSha256: await sha256(buffer), sheetName: selected.sheetName },
    detected: { headerRow: selected.header.row + 1, layerStackColumn: layerColumn, formatId: format.id },
    sections: parsedRows.sections,
    initialSubstrateStep,
    steps: executableSteps,
    images,
    initialStateImageIds,
    unassignedImageIds,
    warnings,
  };
}
