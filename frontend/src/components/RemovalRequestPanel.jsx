import RemovalRequestForm from "./RemovalRequestForm";
import useDialog from "../utils/useDialog";
import { SUPPORT_EMAIL } from "../constants/legal";

// ─── Intimate image removal: the public page ─────────────────────────────────
// The "clear and conspicuous notice" the TAKE IT DOWN Act requires, with the
// request form. Reached from the sign-in screen and the Help Center, so anyone
// can use it, with or without an account.
// ─────────────────────────────────────────────────────────────────────────────

const colors = {
  bg: "#222222", inputBg: "#2a2a2a", teal: "#5DEBD7", text: "#ffffff",
  textSecondary: "#cccccc", muted: "#999999", border: "rgba(255,255,255,0.1)", danger: "#ff6b6b",
};
const font = "'Kanit', sans-serif";

// Plain-language notice, also shown in the Help Center
export const REMOVAL_NOTICE = [
  "If someone has posted an intimate image of you on Ponytail without your consent, including a fake or AI-made one, you can ask us to remove it. You don't need a Ponytail account.",
  "We remove the image, and any identical copies we find, within 48 hours of receiving a complete request, and we stop the same image being uploaded again. We'll email you to say what we did.",
  "A complete request has your name and contact details, where the image is, a statement that you believe in good faith it was shared without consent, and your signature (typing your name is fine). You can also ask for someone else, such as your child.",
];

export default function RemovalRequestPanel({ isOpen, onClose }) {
  const dialog = useDialog({ isOpen, onClose, label: "Report an intimate image" });
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 1500, pointerEvents: isOpen ? "all" : "none" }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.65)", opacity: isOpen ? 1 : 0, transition: "opacity 0.25s ease" }} />
      <div {...dialog} style={{
        position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "92%", overflowY: "auto",
        backgroundColor: colors.bg, borderTopLeftRadius: "24px", borderTopRightRadius: "24px",
        padding: "20px 22px 28px", boxShadow: "0 -8px 40px rgba(0,0,0,0.6)",
        transform: isOpen ? "translateY(0)" : "translateY(100%)", transition: "transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
          <h2 style={{ fontSize: "18px", fontWeight: "700", color: colors.text, fontFamily: font, margin: 0 }}>
            Report an intimate image
          </h2>
          <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", color: colors.muted, fontSize: "22px", cursor: "pointer", padding: "4px 8px" }}>×</button>
        </div>
        {REMOVAL_NOTICE.map((p) => (
          <p key={p.slice(0, 20)} style={{ fontSize: "13.5px", color: colors.textSecondary, fontFamily: font, lineHeight: 1.55, margin: "0 0 10px" }}>{p}</p>
        ))}
        <p style={{ fontSize: "12.5px", color: colors.muted, fontFamily: font, lineHeight: 1.5, margin: "0 0 6px" }}>
          You can also email {SUPPORT_EMAIL} with the same details. If you're in danger, call 911.
        </p>
        {isOpen && <RemovalRequestForm colors={colors} font={font} />}
      </div>
    </div>
  );
}
