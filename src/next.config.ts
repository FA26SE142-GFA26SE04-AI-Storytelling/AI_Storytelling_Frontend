import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "api.taletale.site",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/forgot-password',
        destination: '/?auth=forgot',
        permanent: false,
      },
      {
        source: '/reset-password',
        destination: '/?auth=reset',
        permanent: false,
      },
      // Link cũ đã được chia sẻ trước khi đổi sang URL tiếng Anh.
      {
        source: '/chinh-sach',
        destination: '/policy',
        permanent: true,
      },
      {
        source: '/invitations/:path*',
        destination: '/',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
