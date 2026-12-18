import { useState } from "react";
import { sendRemovalRequest } from "../services/reportService";

// ─── Request removal of an intimate image shared without consent ─────────────
// TAKE IT DOWN Act (47 U.S.C. 223a). Used in the Report sheet (when the person
// reporting is the person shown, or acting for them) and in RemovalRequestPanel
// (open to anyone, signed in or not). Asks for exactly what makes a request
// valid: a signature, where the image is, a good-faith statement, and contact
// details. The team removes it, and identical copies, within 48 hours
// (backend/scripts/removalRequests.js).
//
// Props: target (optional, from a Report button: { type, id, title, artist }),
//        colors, font, onDone(caseNumber) (optional).
// ─────────────────────────────────────────────────────────────────────────────

export const GOOD_FAITH_STATEMENT = "I have a good-faith belief that the intimate image identified in this request was shared without the consent of the person shown.";

export default function RemovalRequestForm({ target = null, colors, font, onDone }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [onBehalf, setOnBehalf] = useState(false);
  const [relationship, setRelationship] = useState("");
  const [locator, setLocator] = useState("");
  const [details, setDetails] = useState("");
  const [signature, setSignature] = useState("");
  const [goodFaith, setGoodFaith] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);   // { caseNumber, dueAt }

  const ready = name.trim() && email.trim() && signature.trim() && goodFaith
    && (target || locator.trim()) && (!onBehalf || relationship.trim()) && !sending;

  const submit = async () => {
    if (!ready) return;
    setSending(true); setError(null);
    try {
      const result = await sendRemovalRequest({
        name: name.trim(), email: email.trim(), signature: signature.trim(), goodFaith,
        onBehalf, relationship: onBehalf ? relationship.trim() : null,
        locator: locator.trim() || null, details: details.trim() || null,
        targetType: target?.type || null, targetId: target?.id ?? null, title: target?.title, artist: target?.artist,
      });
      setSent(result);
      onDone?.(result.caseNumber);
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't send your request. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  const label = { display: "block", fontSize: "12px", color: colors.muted, fontFamily: font, margin: "10px 2px 6px" };
  const input = {
    width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px",
    backgroundColor: colors.inputBg, border: `1.5px solid ${colors.border}`, color: colors.text,
    fontSize: "14px", fontFamily: font, outline: "none",
  };
  const check = { display: "flex", gap: "10px", alignItems: "flex-start", fontSize: "13px", color: colors.text, fontFamily: font, lineHeight: 1.5, margin: "12px 2px 0", cursor: "pointer" };
  const box = { marginTop: "3px", width: "16px", height: "16px", accentColor: colors.teal, flexShrink: 0 };

  if (sent) {
    return (
      <div role="status" style={{ fontFamily: font, color: colors.text }}>
        <div style={{ fontSize: "17px", fontWeight: "700", marginBottom: "8px" }}>Request received</div>
        <div style={{ fontSize: "14px", color: colors.textSecondary || colors.text, lineHeight: 1.55, marginBottom: "10px" }}>
          Your case number is <strong>{sent.caseNumber}</strong>. We'll remove the image and any identical copies within 48 hours,
          and email you at the address you gave to say what we did. Keep the case number in case you need to contact us.
        </div>
        <div style={{ fontSize: "12.5px", color: colors.muted, lineHeight: 1.55 }}>
          For help on other sites: StopNCII.org (adults) and takeitdown.ncmec.org (images taken when you were under 18).
        </div>
      </div>
    );
  }

  return (
    <div>
      <label style={label} htmlFor="rr-name">Your full name</label>
      <input id="rr-name" autoComplete="name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} style={input} />

      <label style={label} htmlFor="rr-email">Your email (we'll reply here)</label>
      <input id="rr-email" type="email" autoComplete="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} style={input} />

      <label style={check}>
        <input type="checkbox" checked={onBehalf} onChange={(e) => setOnBehalf(e.target.checked)} style={box} />
        <span>I'm asking for someone else (for example, as their parent or lawyer)</span>
      </label>
      {onBehalf && (
        <>
          <label style={label} htmlFor="rr-rel">How are you connected to the person shown?</label>
          <input id="rr-rel" autoComplete="off" value={relationship} maxLength={100} onChange={(e) => setRelationship(e.target.value)} style={input} />
        </>
      )}

      {!target && (
        <>
          <label style={label} htmlFor="rr-where">Where is the image on Ponytail? A link, or the username and where it appears</label>
          <textarea id="rr-where" value={locator} maxLength={1000} rows={2} onChange={(e) => setLocator(e.target.value)} style={{ ...input, resize: "none" }} />
        </>
      )}

      <label style={label} htmlFor="rr-details">Anything else that helps us (optional)</label>
      <textarea id="rr-details" value={details} maxLength={2000} rows={2} onChange={(e) => setDetails(e.target.value)} style={{ ...input, resize: "none" }} />

      <label style={check}>
        <input type="checkbox" checked={goodFaith} onChange={(e) => setGoodFaith(e.target.checked)} style={box} />
        <span>{GOOD_FAITH_STATEMENT}</span>
      </label>

      <label style={label} htmlFor="rr-sign">Signature: type your full name</label>
      <input id="rr-sign" autoComplete="off" value={signature} maxLength={100} onChange={(e) => setSignature(e.target.value)} style={input} />

      {error && <div role="alert" style={{ color: colors.danger, fontSize: "13px", fontFamily: font, marginTop: "10px" }}>{error}</div>}

      <button onClick={submit} disabled={!ready} style={{
        width: "100%", marginTop: "16px", padding: "13px", borderRadius: "50px", border: "none",
        backgroundColor: colors.teal, color: "#1a1a1a", fontSize: "15px", fontWeight: "700", fontFamily: font,
        cursor: ready ? "pointer" : "default", opacity: ready ? 1 : 0.4,
      }}>
        {sending ? "Sending..." : "Send removal request"}
      </button>
      <div style={{ fontSize: "11.5px", color: colors.muted, fontFamily: font, lineHeight: 1.5, marginTop: "10px", textAlign: "center" }}>
        We keep this request to show what we did about it. We don't share it with the person who posted the image.
      </div>
    </div>
  );
}
