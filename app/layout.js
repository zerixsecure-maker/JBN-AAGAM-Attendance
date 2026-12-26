import './globals.css';
import Nav from '@/components/Nav';

export const metadata = {
  title: 'JBN Aagam Goregaon · Attendance',
  description: 'Attendance and zone tracker',
  robots: { index: false, follow: false },
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#23336b' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main className="page">{children}</main>
      </body>
    </html>
  );
}
