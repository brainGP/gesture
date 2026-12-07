/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // A WebSocket upgrade cannot follow Next's automatic /socket.io/ -> /socket.io
  // redirect. Preserve both forms so already-open older clients can reconnect.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' }
    ] }];
  }
};
export default nextConfig;
