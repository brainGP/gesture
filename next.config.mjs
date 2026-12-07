/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // A WebSocket upgrade cannot follow Next's automatic /socket.io/ -> /socket.io
  // redirect. Preserve both forms so already-open older clients can reconnect.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [{source: '/gestures/hand-atlas.bf82c6144702.png',headers: [{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]}, { source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' }
    ] }];
  }
};
export default nextConfig;
