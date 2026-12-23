import type { ReactNode } from "react";
import { ActivityIcon, InboxIcon, TasksIcon, TodayIcon, YouIcon } from "./Icons";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./Sidebar.module.css";

export type Section = "today" | "inbox" | "tasks" | "activity" | "you";

const SECTIONS: { id: Section; label: string; href: string; icon: ReactNode; private?: boolean }[] = [
  { id: "today", label: "Today", href: "/", icon: <TodayIcon /> },
  { id: "inbox", label: "Inbox", href: "/inbox", icon: <InboxIcon />, private: true },
  { id: "tasks", label: "Tasks", href: "/tasks", icon: <TasksIcon />, private: true },
  { id: "activity", label: "Activity", href: "/activity", icon: <ActivityIcon />, private: true },
  { id: "you", label: "You", href: "/you", icon: <YouIcon />, private: true },
];

/**
 * Main navigation: a sidebar on wide screens, a tab bar fixed to the bottom
 * on phones. Signed-out visitors are sent to sign in for private sections.
 */
export function Sidebar({ active, signedIn = false }: { active: Section; signedIn?: boolean }) {
  return (
    <nav aria-label="Main" className={styles.sidebar}>
      <div className={styles.brand}>
        <Logo size={34} href="/" />
        <ThemeToggle className={styles.themeWide} />
      </div>
      <ul className={styles.list}>
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={s.private && !signedIn ? "/sign-in" : s.href}
              className={s.id === active ? `${styles.link} ${styles.active}` : styles.link}
              aria-current={s.id === active ? "page" : undefined}
            >
              <span className={styles.icon}>{s.icon}</span>
              <span className={styles.label}>{s.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The sun/moon switch in a page's top row on phones (the sidebar's one is hidden there). */
export function PhoneThemeToggle() {
  return <ThemeToggle className={styles.themePhone} />;
}
