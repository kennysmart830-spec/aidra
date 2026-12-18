import styles from "./Timeline.module.css";

export interface TimelineRow {
  id: string;
  time: string;
  title: string;
  detail: string;
  highlight?: boolean;
  past?: boolean;
  joinUrl?: string;
}

/** The day's events. "highlight" marks the next one; past events are faded. */
export function Timeline({ items, label = "Today" }: { items: TimelineRow[]; label?: string }) {
  return (
    <section className={styles.section} aria-labelledby="today-heading">
      <h2 id="today-heading" className={styles.heading}>
        {label}
      </h2>
      {items.length === 0 ? (
        <p className={styles.empty}>Nothing on your calendar today. A clear day.</p>
      ) : (
        <ol className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={item.past ? `${styles.row} ${styles.past}` : styles.row}>
              <time className={item.highlight ? `${styles.time} ${styles.next}` : styles.time}>{item.time}</time>
              <div className={styles.text}>
                <span className={styles.title}>{item.title}</span>
                <span className={styles.detail}>{item.detail}</span>
              </div>
              {item.joinUrl ? (
                <a className={styles.join} href={item.joinUrl} target="_blank" rel="noreferrer">
                  Join
                </a>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
