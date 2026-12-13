import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable React strict mode for better development experience
  reactStrictMode: true,

  // Dev Origins
  allowedDevOrigins: ["127.0.0.1", 'odyssey.local'],

  // Allow images from Spotify and Last.fm CDNs
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "i.scdn.co", // Spotify CDN
        pathname: "/image/**",
      },
      {
        protocol: "https",
        hostname: "lastfm.freetls.fastly.net", // Last.fm CDN
        pathname: "/i/u/**",
      },
    ],
  },
};

export default nextConfig;
