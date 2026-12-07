import './globals.css';
import './studio.css';
import {siteOrigin,pageMetadata} from '@/lib/site-metadata';

export const metadata = {
  ...pageMetadata('Гарын тоглоом', 'Дохиогоо зааж, Монгол болон Англи текстэд хөрвүүл. Найзуудтайгаа камераар гарын тоглоом тогло.'),
  metadataBase: new URL(siteOrigin()),
  title: {default: 'Гарын тоглоом · Handplay', template: '%s · Handplay'},
  applicationName: 'Handplay'
};
export const viewport={width:'device-width',initialScale:1,themeColor:'#132219'};

export default function RootLayout({ children }) {
  return <html lang="mn"><body>{children}</body></html>;
}
