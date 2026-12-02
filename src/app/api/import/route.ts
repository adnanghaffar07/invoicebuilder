import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BUCKET } from "@/lib/load";
import { COUNTRIES } from "@/lib/invoice";
import { claudeEnabled, claudeParse } from "@/lib/import/claude";
import { pdfLines } from "@/lib/import/pdf-text";
import { heurParse } from "@/lib/import/parse-text";
import type { ParsedInvoice } from "@/lib/types";
import { deepClean } from "@/lib/sanitize";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX = 4 * 1024 * 1024; // stays under serverless request limits (e.g. Vercel 4.5 MB)
const TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to import." }, { status: 400 });
  const type = file.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : "");
  if (!TYPES.includes(type)) return NextResponse.json({ error: "Please choose a PDF, PNG or JPG file." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "That file is over 4 MB." }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPdf = type === "application/pdf";

  let parsed: ParsedInvoice | null = null;
  let method: "ai" | "pdf_text" = "ai";
  let note = "";
  if (claudeEnabled()) {
    try {
      parsed = await claudeParse(bytes, type);
    } catch (e) {
      console.error("Claude import failed", e);
      note = "Claude couldn’t read this file, so the built-in reader was used.";
    }
  }
  if (!parsed) {
    if (!isPdf) {
      return NextResponse.json(
        { error: claudeEnabled() ? "This image couldn’t be read. Try a PDF of the invoice." : "Image import needs Claude. Add ANTHROPIC_API_KEY, or import a PDF instead." },
        { status: 422 },
      );
    }
    try {
      const lines = await pdfLines(bytes.slice());
      if (lines.map((l) => l.text).join("").trim().length < 40) {
        return NextResponse.json({ error: "No readable text was found in this PDF (it may be a scan). Add ANTHROPIC_API_KEY to read scanned invoices." }, { status: 422 });
      }
      parsed = heurParse(lines, COUNTRIES);
      method = "pdf_text";
    } catch (e) {
      console.error("PDF parse failed", e);
      return NextResponse.json({ error: "This PDF couldn’t be opened. It may be protected or damaged." }, { status: 422 });
    }
  }

  parsed = deepClean(parsed);

  // Keep the original file and what was read from it.
  const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-80) || "invoice";
  const path = `${auth.user.id}/imports/${Date.now()}-${safe}`;
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false });
  const { data: row, error } = await supabase
    .from("invoice_imports")
    .insert({ file_name: file.name.slice(0, 200), file_path: up.error ? null : path, method, extracted: parsed })
    .select("id")
    .single();
  if (error) console.error("Saving import record failed", error);

  return NextResponse.json({ importId: row?.id ?? null, method, note, parsed, fileName: file.name });
}
