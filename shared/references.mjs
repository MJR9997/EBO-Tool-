import path from "node:path";
import ExcelJS from "exceljs";
import { parse as parseCSV } from "csv-parse/sync";
import JSZip from "jszip";
import { DOMParser } from "@xmldom/xmldom";
import { extractTGML } from "../server/engineering.mjs";
const err = (message, status = 400) =>
  Object.assign(new Error(message), { status });
async function checkZip(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files);
  if (
    entries.length > 3000 ||
    entries.reduce((sum, f) => sum + (f._data?.uncompressedSize || 0), 0) > 80e6
  )
    throw err("Archive expands beyond the 80 MB / 3000 entry safety limit.");
}
export async function analyzeReference(file, options = {}) {
  const ext = path.extname(file.originalname).toLowerCase();
  const b = file.buffer;
  if (ext === ".tgml") {
    extractTGML(b.toString(), "check");
    return {
      format: "TGML",
      text: "Components, scripts, bindings and dependencies available in the equipment library.",
    };
  }
  if (ext === ".aut") {
    const source = b.toString("utf8");
    if (/<!DOCTYPE|<!ENTITY/i.test(source))
      throw err("AUT entity declarations are not supported.");
    const errors = [];
    const doc = new DOMParser({
      errorHandler: {
        warning: (m) => errors.push(m),
        error: (m) => errors.push(m),
        fatalError: (m) => errors.push(m),
      },
    }).parseFromString(source, "application/xml");
    return {
      format: "AUT reference",
      text:
        errors.length || !doc.documentElement
          ? "Original stored. This AUT could not be parsed as XML; inspect in its exporting EBO workflow."
          : "Reference XML root: " +
            doc.documentElement.tagName +
            "\nElement names: " +
            [
              ...new Set(
                Array.from(doc.getElementsByTagName("*")).map((n) => n.tagName),
              ),
            ]
              .slice(0, 100)
              .join(", "),
      note: "Reference-only inspection. Device metadata and import schema are not verified; no serializer or compiler is derived from this file.",
    };
  }
  if (ext === ".csv") {
    const rows = parseCSV(b.toString("utf8"), {
      bom: true,
      relax_column_count: true,
      skip_empty_lines: true,
      to: 10001,
      max_record_size: 100000,
    });
    return { format: "CSV", sheets: [{ name: "CSV", rows }] };
  }
  if (ext === ".xlsx") {
    await checkZip(b);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(b);
    return {
      format: "Excel",
      sheets: book.worksheets.map((s) => ({
        name: s.name,
        rows: s
          .getSheetValues()
          .slice(1, 10002)
          .map((row) =>
            Array.from(row || [])
              .slice(1)
              .map((v) =>
                typeof v === "object" && v
                  ? v.text ||
                    v.result ||
                    v.richText?.map((t) => t.text).join("") ||
                    ""
                  : (v ?? ""),
              ),
          ),
      })),
    };
  }
  if (ext === ".docx") {
    await checkZip(b);
    const zip = await JSZip.loadAsync(b);
    const entry = zip.file("word/document.xml");
    if (!entry) throw err("DOCX has no document body.");
    const source = await entry.async("string");
    if (/<!DOCTYPE|<!ENTITY/i.test(source))
      throw err("DOCX entity declarations are not supported.");
    const doc = new DOMParser().parseFromString(source, "application/xml");
    const paragraphs = Array.from(doc.getElementsByTagName("w:p"));
    return {
      format: "DOCX",
      text: paragraphs
        .map((p) =>
          Array.from(p.getElementsByTagName("w:t"))
            .map((t) => t.textContent)
            .join(""),
        )
        .join("\n")
        .slice(0, 150000),
      note: "Paragraph text only. Embedded drawings, tables layout and tracked edits need original-document review.",
    };
  }
  if ([".txt", ".md"].includes(ext))
    return { format: "Text", text: b.toString("utf8").slice(0, 150000) };
  if (ext === ".pdf") {
    if (!b.subarray(0, 5).equals(Buffer.from("%PDF-")))
      throw err("The file is not a PDF.");
    return {
      format: "PDF",
      text: options.pdfText?.slice(0, 150000) || "",
      note: options.pdfText
        ? "Text extracted in the browser from up to 50 pages. Scans still require visual review."
        : "Original PDF preserved. No text was extracted; scanned drawings require visual review.",
    };
  }
  if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    const valid =
      ext === ".png"
        ? b
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : ext === ".webp"
          ? b.toString("ascii", 0, 4) === "RIFF" &&
            b.toString("ascii", 8, 12) === "WEBP"
          : b[0] === 255 && b[1] === 216;
    if (!valid) throw err("Image content does not match its extension.");
    return {
      format: "Image",
      note: "Visual reference; enter and confirm the equipment interpretation before applying it.",
    };
  }
  throw err(
    "Supported: TGML, AUT reference, CSV, XLSX, DOCX, PDF, PNG, JPG, WEBP, TXT and MD. Convert CAD, XLS and RAR first.",
  );
}
