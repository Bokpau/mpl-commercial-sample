import './globals.css';

export const metadata = {
  title: 'MLBB Per-Second Data Service — Sample',
  description: 'Sample of a licensed per-second MLBB data service: live overlays, post-game metrics, replay studio, raw export.'
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
