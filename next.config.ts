import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // These run on the server only and must not be bundled.
  serverExternalPackages: ["@react-pdf/renderer", "pdfjs-dist"],
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
