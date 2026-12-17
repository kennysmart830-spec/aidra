import styles from "./Sidebar.module.css";

type Section = "today" | "inbox" | "tasks" | "activity" | "you";

const SECTIONS: { id: Section; label: string; href: string }[] = [
  { id: "today", label: "Today", href: "/" },
  { id: "inbox", label: "Inbox", href: "#" },
  { id: "tasks", label: "Tasks", href: "#" },
  { id: "activity", label: "Activity", href: "#" },
  { id: "you", label: "You", href: "#" },
];

export function Sidebar({ active, inboxCount }: { active: Section; inboxCount?: number }) {
  return (
    <nav aria-label="Main" className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.mark} aria-hidden="true">
          a
        </span>
        <span className={styles.name}>Aidra</span>
      </div>
      <ul className={styles.list}>
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={s.href}
              className={s.id === active ? `${styles.link} ${styles.active}` : styles.link}
              aria-current={s.id === active ? "page" : undefined}
            >
              {s.label}
              {s.id === "inbox" && inboxCount ? (
                <span className={styles.count} aria-label={`${inboxCount} unread`}>
                  {inboxCount}
                </span>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
