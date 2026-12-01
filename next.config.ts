import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  experimental: { cpus: 1, webpackBuildWorker: true, webpackMemoryOptimizations: true, preloadEntriesOnStart: false },
  typescript: { tsconfigPath: 'tsconfig.aws.json' },
  logging: { incomingRequests: { ignore: [/\/api\/email-integration\/google\//] } },
  async headers() {
    return ['/activate/:kind', '/register/:path*', '/reset-password', '/forgot-password', '/api/email-integration/:path*'].map(source => ({
      source,
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ],
    }));
  },
};

export default nextConfig;
