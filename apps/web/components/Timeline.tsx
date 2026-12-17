import type { demo } from "@aidra/core";
import styles from "./Timeline.module.css";

type TimelineItem = demo.TimelineItem;

export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <section className={styles.section} aria-labelledby="today-heading">
      <h2 id="today-heading" className={styles.heading}>
        Today
      </h2>
      <ol className={styles.list}>
        {items.map((item) => (
          <li key={item.id} className={styles.row}>
            <time className={item.highlight ? `${styles.time} ${styles.next}` : styles.time}>{item.time}</time>
            <div className={styles.text}>
              <span className={styles.title}>{item.title}</span>
              <span className={styles.detail}>{item.detail}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
