import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { createClient } from "@/lib/supabase/server";
import { BUCKET, loadInvoice } from "@/lib/load";
import { InvoicePdf } from "@/components/pdf/InvoicePdf";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new Response("Not signed in", { status: 401 });

  const v = await loadInvoice(supabase, id);
  if (!v) return new Response("Invoice not found", { status: 404 });

  let logo: string | null = null;
  if (v.logoPath) {
    const { data } = await supabase.storage.from(BUCKET).download(v.logoPath);
    if (data) {
      const buf = Buffer.from(await data.arrayBuffer());
      const type = data.type && data.type.startsWith("image/") ? data.type : "image/png";
      logo = `data:${type};base64,${buf.toString("base64")}`;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdf = await renderToBuffer(createElement(InvoicePdf, { v, logo }) as any);
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  const name = `Invoice - ${v.number.replace(/[\\/:*?"<>|]/g, "-")}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
