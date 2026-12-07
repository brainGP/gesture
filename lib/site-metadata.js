export function siteOrigin(env = process.env) {
  const candidates = [env.APP_ORIGIN, env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`, env.VERCEL_URL && `https://${env.VERCEL_URL}`];
  for (const value of candidates) {
    if (!value) continue;
    try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) return url.origin; } catch {}
  }
  return 'https://gesture-red-pi.vercel.app';
}
export function pageMetadata(title, description, path = '/') {
  return {
    title, description,
    alternates: {canonical: path},
    openGraph: {type: 'website', siteName: 'Handplay', locale: 'mn_MN', alternateLocale: ['en_US'], url: path, title: `${title} · Handplay`, description,
      images: [{url: '/opengraph-image', width: 1200, height: 630, alt: 'Handplay — Learn gestures. Speak with your hands. Play together.'}]},
    twitter: {card: 'summary_large_image', title: `${title} · Handplay`, description, images: ['/opengraph-image']}
  };
}
