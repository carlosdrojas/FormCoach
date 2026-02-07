import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Jump Form Coach',
  description: 'AI-powered vertical jump form analysis with real-time pose estimation',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
      </head>
      <body style={{
        margin: 0,
        padding: 0,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        background: '#0a0a14',
        color: '#e0e0e0',
        minHeight: '100vh',
      }}>
        {children}
      </body>
    </html>
  );
}
