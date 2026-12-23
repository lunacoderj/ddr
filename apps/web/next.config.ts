import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname, "../../"),
  transpilePackages: [
    "@ddr/contracts",
    "@ddr/design-tokens",
    "@ddr/utils",
    "@ddr/api-client",
  ],
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
};

export default nextConfig;
