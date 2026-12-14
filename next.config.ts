import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // A imagem de prévia do link lê as logos do disco no servidor
  outputFileTracingIncludes: {
    '/[negocio]/opengraph-image': ['./public/logos/**/*'],
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'lh4.googleusercontent.com' },
      { protocol: 'https', hostname: 'lh5.googleusercontent.com' },
      { protocol: 'https', hostname: 'lh6.googleusercontent.com' },
      { protocol: 'https', hostname: 'ofmfgrwtrpuoihajenia.supabase.co' },
    ],
  },
};

export default nextConfig;
