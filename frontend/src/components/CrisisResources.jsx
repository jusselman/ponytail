// ─── Crisis resources ─────────────────────────────────────────────────────────
// Shown in the Help Center and after a self-harm report (ReportSheet). One copy
// of the wording so both places stay the same. US numbers; findahelpline.com
// covers other countries.

const font = "'Kanit', sans-serif";

export default function CrisisResources({ colors, title = "If you or someone else is in crisis", style }) {
  const link = { color: colors.teal, textDecoration: "none", fontWeight: "600" };
  return (
    <div role="region" aria-label="Crisis support" style={{
      backgroundColor: colors.bgCard || "#2a2a2a", borderRadius: "14px", border: `1px solid ${colors.teal}`,
      padding: "16px 18px", ...style,
    }}>
      <h3 style={{ fontSize: "14px", fontWeight: "700", color: colors.text, fontFamily: font, margin: "0 0 8px" }}>
        {title}
      </h3>
      <div style={{ fontSize: "13px", color: colors.textSecondary || colors.muted, fontFamily: font, lineHeight: 1.6 }}>
        If you're thinking about suicide or are worried about someone, call or text{" "}
        <a href="tel:988" style={link}>988</a>
        {" "}to reach the 988 Suicide &amp; Crisis Lifeline. It's free, confidential, and open 24/7 in the US.
        If someone is in immediate danger, call <a href="tel:911" style={link}>911</a>.
        Outside the US,{" "}
        <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer" style={link}>findahelpline.com</a>
        {" "}lists free services in your country.
      </div>
    </div>
  );
}
