import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Transpile local @cosmo/* packages (linked via file: protocol)
  transpilePackages: [
    '@cosmo/core-schema',
    '@cosmo/validator',
    '@cosmo/renderer-web',
    '@cosmo/ai-adapter',
  ],

  // Turbopack config (Next.js 16+)
  turbopack: {
    // @cosmo/* packages: file: linked from cosmo-ui workspace
    // Symlinks replaced with real dirs via postinstall (Turbopack can't follow external symlinks)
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
