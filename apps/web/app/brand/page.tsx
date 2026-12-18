import { Logo, LogoMark, Wordmark } from "@/components/Logo";

export const metadata = { title: "Brand · Aidra" };

/** Brand sheet: the logo at every size, on light and dark. */
export default function BrandPage() {
  return (
    <main style={{ padding: 48, display: "flex", flexDirection: "column", gap: 40 }}>
      <div style={{ display: "flex", gap: 32, alignItems: "flex-end" }}>
        <LogoMark size={160} title="Aidra" />
        <LogoMark size={96} />
        <LogoMark size={64} />
        <LogoMark size={40} />
        <LogoMark size={24} />
      </div>
      <div style={{ display: "flex", gap: 40, alignItems: "center", flexWrap: "wrap" }}>
        <Logo size={56} />
        <Logo size={34} />
        <Wordmark size={64} />
      </div>
      <div style={{ background: "#1E5B4A", borderRadius: 24, padding: 40, display: "flex", gap: 40, alignItems: "center" }}>
        <Logo size={56} onDark />
        <LogoMark size={96} tone="onDark" />
      </div>
    </main>
  );
}
