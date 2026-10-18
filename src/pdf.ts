import pdfWorkerURL from "pdfjs-dist/build/pdf.worker.min.mjs?url";
// Extract in the user's browser so Cloudflare does not need a native PDF runtime.
export async function extractPDFText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerURL;
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
  });
  const pdf = await task.promise;
  try {
    let text = "";
    for (let i = 1; i <= Math.min(50, pdf.numPages); i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text +=
        content.items.map((item) => ("str" in item ? item.str : "")).join(" ") +
        "\n";
      if (text.length >= 150000) break;
    }
    return text.slice(0, 150000);
  } finally {
    await task.destroy();
  }
}
