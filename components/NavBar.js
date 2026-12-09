"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavBar() {
  const p = usePathname();
  const items = [
    { href: "/", label: "Week plan", icon: "📅" },
    { href: "/measurements", label: "Sessions", icon: "⏱️" },
    { href: "/erg", label: "PM5 Live", icon: "📡 🚣" },
  ];
  return (
    <nav className="nav">
      <div className="brand">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <circle cx="16" cy="16" r="16" fill="#ff5a1f" />
          <path d="M6 20 Q11 14 16 20 T26 20" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M8 12 L24 7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
        Stroke Log
      </div>
      <div className="links">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className={p === i.href ? "on" : ""}>
            <span>{i.icon}</span>{i.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
