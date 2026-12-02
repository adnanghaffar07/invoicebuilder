import type { NextConfig } from "next";

// Accept either naming: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY,
// or SUPABASE_URL / SUPABASE_ANON_KEY (e.g. as set in Vercel). The values are
// public (URL + publishable key) and are built into the browser bundle either way.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKey,
  },
  // Files these libraries load by path at runtime, which the bundler can't see:
  // pdf.js's worker (import route) and pdfkit's built-in fonts (PDF download).
  outputFileTracingIncludes: {
    "/api/import": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    "/api/invoices/[id]/pdf": ["./node_modules/pdfkit/js/standard-fonts/**/*"],
  },
  // These run on the server only and must not be bundled.
  serverExternalPackages: ["@react-pdf/renderer", "pdfkit", "pdfjs-dist"],
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
