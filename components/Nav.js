'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [['/', 'Dashboard'], ['/attendance', 'Attendance'], ['/members', 'Members']];

export default function Nav() {
  const path = usePathname();
  return (
    <header className="topbar">
      <div className="topbar-in">
        <Link href="/" className="brand">
          <span className="brand-mark">JBN</span>
          <span className="brand-text">Aagam Goregaon<small>Attendance tracker</small></span>
        </Link>
        <nav className="nav">
          {LINKS.map(([href, label]) => {
            const on = href === '/' ? path === '/' : path.startsWith(href);
            return <Link key={href} href={href} className={on ? 'on' : ''}>{label}</Link>;
          })}
        </nav>
      </div>
    </header>
  );
}
