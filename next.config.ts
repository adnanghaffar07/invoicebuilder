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
  // pdf.js loads its worker by path; make sure the import route ships it.
  outputFileTracingIncludes: {
    "/api/import": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
  // These run on the server only and must not be bundled.
  serverExternalPackages: ["@react-pdf/renderer", "pdfjs-dist"],
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
