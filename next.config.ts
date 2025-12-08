import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Turbopack config (Next.js 16+)
  turbopack: {
    // Add turbopack config here if needed
  },

  // Webpack configuration for native modules (better-sqlite3)
  // This is used when running with --webpack flag
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Don't bundle native modules
      config.externals = [...(config.externals || []), 'better-sqlite3'];
    }
    return config;
  },

  // Experimental features
  experimental: {
    // Enable server actions
    serverActions: {
      bodySizeLimit: '1mb',
    },
  },
};

export default nextConfig;
