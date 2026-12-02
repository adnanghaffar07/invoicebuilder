import "server-only";
import { toLines, type Line, type TextItem } from "./parse-text";

/**
 * Load pdf.js for Node. The worker module is imported explicitly and handed to
 * pdf.js via globalThis.pdfjsWorker, so it runs in-process and serverless
 * bundlers (Vercel) include the file — pdf.js would otherwise try to load
 * pdf.worker.mjs by path at runtime, which isn't shipped.
 */
async function loadPdfjs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ]);
  const g = globalThis as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) g.pdfjsWorker = worker;
  return pdfjs;
}

/** Read positioned text from the first pages of a PDF (server side). */
export async function pdfLines(data: Uint8Array, maxPages = 3): Promise<Line[]> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: false, disableFontFace: true }).promise;
  const items: TextItem[] = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      for (const i of tc.items) {
        if (!("str" in i) || !i.str.trim()) continue;
        items.push({
          x: i.transform[4],
          y: (n - 1) * 5000 + vp.height - i.transform[5],
          w: i.width || 0,
          h: Math.abs(i.transform[3]) || 10,
          str: i.str.trim(),
        });
      }
    }
  } finally {
    await doc.destroy();
  }
  return toLines(items);
}
