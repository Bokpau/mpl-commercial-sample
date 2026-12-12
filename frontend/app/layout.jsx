import './globals.css';

export const metadata = {
  title: 'MPL Commercial Sample — Scoped Data, Stats Producer & Replay Studio',
  description: 'Sample commercial platform proving region-scoped data, One-Folder Stats Producer, and gated Replay Studio.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
