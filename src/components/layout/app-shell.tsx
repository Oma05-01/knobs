"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Activity, AudioLines } from "lucide-react";
import type { ReactNode } from "react";

const navigation = [
  { href: "/studio", label: "Studio", number: "01" },
  { href: "/compare", label: "Compare", number: "02" },
  { href: "/economics", label: "Economics", number: "03" },
  { href: "/observatory", label: "Observatory", number: "04" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();

  return (
    <div className="app-frame">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />

      <header className="topbar">
        <Link className="brand" href="/studio" aria-label="Knobs home">
          <span className="brand-mark"><AudioLines size={18} strokeWidth={1.8} /></span>
          <span className="brand-word">knobs<span>.</span></span>
        </Link>

        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const active = pathname === item.href || (item.href !== "/studio" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                className={`nav-link${active ? " is-active" : ""}`}
                href={item.href}
                key={item.href}
                aria-current={active ? "page" : undefined}
              >
                <span className="nav-number">{item.number}</span>
                {item.label}
                {active && <motion.span className="nav-indicator" layoutId="nav-indicator" />}
              </Link>
            );
          })}
        </nav>

        <div className="topbar-status" aria-label="Local simulation mode">
          <span className="status-led" />
          <span>LOCAL SIMULATION</span>
        </div>
      </header>

      <div className="route-frame">
        <motion.div
          key={pathname}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.28, ease: "easeOut" }}
        >
          {children}
        </motion.div>
      </div>

      <footer className="app-footer">
        <span><Activity size={13} /> MODEL INTELLIGENCE / ECONOMICS</span>
        <span>Static research data · No provider requests are sent</span>
      </footer>
    </div>
  );
}
