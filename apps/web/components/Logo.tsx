import styles from "./Logo.module.css";

/**
 * Aidra's mark: a single-storey "ɑ" with a brass dot above its stem, so it
 * reads "ai" (Aidra, and AI). The dot is the "always on" light, and it is
 * the same dot that sits over the i in the wordmark.
 *
 * tone "solid": evergreen tile, paper letter (app icon, sidebar).
 * tone "onDark": no tile, paper letter (on evergreen backgrounds).
 */
export function LogoMark({
  size = 40,
  tone = "solid",
  title,
}: {
  size?: number;
  tone?: "solid" | "onDark";
  title?: string;
}) {
  const letter = "#F6F4EF";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {tone === "solid" ? <rect width="64" height="64" rx="18" fill="#1E5B4A" /> : null}
      {/* the bowl of the ɑ */}
      <circle cx="28.5" cy="37" r="11" fill="none" stroke={letter} strokeWidth="6" />
      {/* the stem, which is also the i */}
      <path d="M42.5 27.5V48" stroke={letter} strokeWidth="6" strokeLinecap="round" fill="none" />
      {/* the always-on dot */}
      <circle cx="42.5" cy="16.5" r="4.6" fill="#C9A15C" />
    </svg>
  );
}

/** "Aidra" set in Fraunces, with the brass dot over the i. */
export function Wordmark({ size = 24, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <span className={styles.wordmark} style={{ fontSize: size, color: onDark ? "#F6F4EF" : undefined }} aria-label="Aidra">
      <span aria-hidden="true">
        A<span className={styles.i}>ı<span className={styles.dot} /></span>dra
      </span>
    </span>
  );
}

/** Mark and wordmark together. */
export function Logo({
  size = 34,
  onDark = false,
  href,
}: {
  size?: number;
  onDark?: boolean;
  href?: string;
}) {
  const inner = (
    <>
      <LogoMark size={size} tone={onDark ? "onDark" : "solid"} />
      <Wordmark size={Math.round(size * 0.68)} onDark={onDark} />
    </>
  );
  return href ? (
    <a href={href} className={styles.logo} aria-label="Aidra home">
      {inner}
    </a>
  ) : (
    <span className={styles.logo}>{inner}</span>
  );
}
