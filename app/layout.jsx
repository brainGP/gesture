import './globals.css';
import './studio.css';

export const metadata = {
  title: 'Гарын тоглоом — найзуудтайгаа шууд тогло',
  description: 'Найзуудтайгаа Хуруудах болон Чулуу, даавуу, хайчийг онлайнаар тогло.',
  applicationName: 'Гарын тоглоом'
};

export default function RootLayout({ children }) {
  return <html lang="mn"><body>{children}</body></html>;
}
