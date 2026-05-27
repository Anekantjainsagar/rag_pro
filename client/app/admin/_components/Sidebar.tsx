"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/admin", label: "Dashboard", icon: "📊" },
  { href: "/admin/monitoring", label: "Monitoring", icon: "📈" },
  { href: "/admin/chats", label: "Chats", icon: "💬" },
  {
    href: "/admin/users",
    label: "Users",
    icon: "👥",
    children: [
      { href: "/admin/users", label: "User Management", icon: "📋" },
      { href: "/admin/users/login-attempts", label: "Login Attempts", icon: "🔑" },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    return pathname.startsWith(href);
  };

  return (
    <aside className="w-64 border-r border-[var(--border)] bg-[var(--surface)] flex flex-col shrink-0">
      <div className="p-4 border-b border-[var(--border)]">
        <h2 className="text-lg font-bold">Admin Panel</h2>
      </div>
      <nav className="flex-1 p-2 space-y-1">
        {links.map((link) => (
          <div key={link.href}>
            <Link
              href={link.href}
              className={`flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                isActive(link.href)
                  ? "bg-white/10 text-[var(--foreground)]"
                  : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-white/5"
              }`}
            >
              <span>{link.icon}</span>
              <span>{link.label}</span>
            </Link>
            {link.children && isActive(link.href) && (
              <div className="ml-4 mt-1 space-y-1">
                {link.children.map((child) => (
                  <Link
                    key={child.href}
                    href={child.href}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded text-sm transition-colors ${
                      pathname === child.href
                        ? "bg-white/10 text-[var(--foreground)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-white/5"
                    }`}
                  >
                    <span>{child.icon}</span>
                    <span>{child.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
    </aside>
  );
}
