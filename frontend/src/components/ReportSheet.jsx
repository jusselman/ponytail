import { useState, useEffect } from "react";
import { useUI } from "../context/UIContext";
import { sendReport } from "../services/reportService";
import { blockUser } from "../services/blockService";
import CrisisResources from "./CrisisResources";
import RemovalRequestForm from "./RemovalRequestForm";
import useDialog from '../utils/useDialog';

// ─── Report Sheet ─────────────────────────────────────────────────────────────
// Slides up when someone taps Report on a track, Bulletin post or reply, a
// conversation, or a profile. Open it from anywhere with openReport(target)
// from UIContext, and mount <ReportSheet /> in each screen's phone frame next
// to <MessagesLayer />. target:
//   { type: 'track', title, artist }               (found on the server by title + artist)
//   { type: 'post' | 'reply', id, username }
//   { type: 'conversation', id, username }
//   { type: 'user', id: username, username }
// username (optional) is who posted it, so the sheet can offer to block them.
// Reports go to the team's queue (backend/scripts/reviewReports.js), reviewed
// within 24 hours (Terms section 7). The reported person never learns who sent it.
// ─────────────────────────────────────────────────────────────────────────────

const colors = {
  bg: "#2a2a2a",
  bgCard: "#242424",
  inputBg: "#242424",
  teal: "#5DEBD7",
  text: "#ffffff",
  textSecondary: "#cccccc",
  muted: "#999999",
  border: "rgba(255,255,255,0.08)",
  danger: "#ff6b6b",
};
const font = "'Kanit', sans-serif";

const REASONS = [
  { key: "spam", label: "Spam or a scam" },
  { key: "harassment", label: "Harassment or hate" },
  { key: "sexual", label: "Sexual content" },
  { key: "violence", label: "Violence or threats" },
  { key: "self_harm", label: "Self-harm or suicide" },
  { key: "copyright", label: "Stolen music or copyright" },
  { key: "impersonation", label: "Pretending to be someone else" },
  // Only where an image can be: a post's photo, a profile photo, a track cover
  { key: "intimate", label: "Intimate image shared without consent", types: ["post", "user", "track"] },
  { key: "other", label: "Something else" },
];

const WHAT = { track: "this track", post: "this post", reply: "this reply", conversation: "this conversation", user: "this profile" };

export default function ReportSheet() {
  const { reportTarget, closeReport } = useUI();
  const isOpen = Boolean(reportTarget);
  const [target, setTarget] = useState(null);          // kept while the sheet slides away
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState("");
  const [stage, setStage] = useState("form");           // form | sent
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [blockState, setBlockState] = useState("idle"); // idle | blocking | blocked | failed
  // Intimate image: is it of the person reporting (or someone they act for)?
  // Then it's a legal removal request (48 hours), not just a report.
  const [isSubject, setIsSubject] = useState(null);     // null | true | false

  useEffect(() => {
    if (!reportTarget) return;
    setTarget(reportTarget);
    setReason(null); setNote(""); setStage("form");
    setSending(false); setError(null); setBlockState("idle"); setIsSubject(null);
  }, [reportTarget]);

  const send = async () => {
    if (!reason || sending) return;
    setSending(true); setError(null);
    try {
      await sendReport({ ...target, reason, note: note.trim() });
      setStage("sent");
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't send your report. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  const block = async () => {
    setBlockState("blocking");
    try { await blockUser(target.username); setBlockState("blocked"); } catch { setBlockState("failed"); }
  };

  const what = WHAT[target?.type] || "this";
  const pill = (active) => ({
    width: "100%", textAlign: "left", padding: "11px 14px", borderRadius: "12px", cursor: "pointer",
    backgroundColor: active ? "rgba(93,235,215,0.12)" : colors.inputBg,
    border: `1.5px solid ${active ? colors.teal : colors.border}`,
    color: colors.text, fontSize: "14px", fontFamily: font, marginBottom: "8px",
  });
  const primary = (enabled) => ({
    width: "100%", padding: "13px", borderRadius: "50px", border: "none",
    backgroundColor: colors.teal, color: "#1a1a1a", fontSize: "15px", fontWeight: "700",
    fontFamily: font, cursor: enabled ? "pointer" : "default", opacity: enabled ? 1 : 0.4,
  });

  const dialog = useDialog({ isOpen: isOpen, onClose: () => { if (!sending) closeReport(); }, label: `Report ${what}` });
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 1400, pointerEvents: isOpen ? "all" : "none" }}>
      <div
        onClick={sending ? undefined : closeReport}
        style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.65)", opacity: isOpen ? 1 : 0, transition: "opacity 0.25s ease" }}
      />
      <div {...dialog}
        style={{
          position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "88%", overflowY: "auto",
          backgroundColor: colors.bg, borderTopLeftRadius: "24px", borderTopRightRadius: "24px",
          padding: "18px 20px 24px", boxShadow: "0 -8px 40px rgba(0,0,0,0.6)",
          transform: isOpen ? "translateY(0)" : "translateY(100%)",
          transition: "transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)",
        }}
      >
        <div style={{ width: "36px", height: "4px", borderRadius: "2px", backgroundColor: colors.border, margin: "0 auto 16px" }} />

        {target && stage === "form" && (
          <>
            <h2 style={{ fontSize: "18px", fontWeight: "700", color: colors.text, fontFamily: font, margin: "0 0 4px" }}>
              Report {what}
            </h2>
            <div style={{ fontSize: "13px", color: colors.muted, fontFamily: font, marginBottom: "16px" }}>
              What's wrong with it? {target.username ? `@${target.username} won't know who reported them.` : ""}
            </div>

            <div role="radiogroup" aria-label="Reason">
              {REASONS.filter((r) => !r.types || r.types.includes(target.type)).map((r) => (
                <button key={r.key} role="radio" aria-checked={reason === r.key} onClick={() => { setReason(r.key); setIsSubject(null); }} style={pill(reason === r.key)}>
                  {r.label}
                </button>
              ))}
            </div>

            {reason === "copyright" && (
              <div style={{ fontSize: "12px", color: colors.muted, fontFamily: font, lineHeight: 1.5, margin: "4px 2px 10px" }}>
                If you own the rights, you can also send a formal copyright notice. The Terms of Service (section 5) explain how.
              </div>
            )}
            {reason === "self_harm" && (
              <CrisisResources colors={colors} title="If someone may be in danger right now" style={{ margin: "4px 0 12px" }} />
            )}

            {reason === "intimate" && (
              <div style={{ margin: "4px 0 12px" }}>
                <div id="intimate-q" style={{ fontSize: "13.5px", color: colors.text, fontFamily: font, lineHeight: 1.5, margin: "4px 2px 8px" }}>
                  Is this an image of you, or of someone you're asking for (such as your child)?
                </div>
                <div role="radiogroup" aria-labelledby="intimate-q" style={{ display: "flex", gap: "8px" }}>
                  <button role="radio" aria-checked={isSubject === true} onClick={() => setIsSubject(true)} style={{ ...pill(isSubject === true), marginBottom: 0 }}>Yes</button>
                  <button role="radio" aria-checked={isSubject === false} onClick={() => setIsSubject(false)} style={{ ...pill(isSubject === false), marginBottom: 0 }}>No</button>
                </div>
                {isSubject === true && (
                  <div style={{ fontSize: "12.5px", color: colors.muted, fontFamily: font, lineHeight: 1.5, margin: "12px 2px 0" }}>
                    We'll remove it and any identical copies within 48 hours of this request. The person who posted it won't see your details.
                  </div>
                )}
              </div>
            )}

            {reason === "intimate" && isSubject === true && (
              <RemovalRequestForm
                target={{ type: target.type, id: target.id, title: target.title, artist: target.artist }}
                colors={colors} font={font}
              />
            )}
            {reason === "intimate" && isSubject === true && (
              <button onClick={closeReport} style={{ ...primary(true), backgroundColor: "rgba(255,255,255,0.08)", color: colors.text, marginTop: "10px" }}>
                Close
              </button>
            )}

            {(reason !== "intimate" || isSubject === false) && (<>
            <label style={{ display: "block", fontSize: "12px", color: colors.muted, fontFamily: font, margin: "8px 2px 6px" }}>
              Anything else we should know? (optional)
            </label>
            <textarea
              aria-label="Anything else we should know? (optional)"
              value={note} maxLength={1000} rows={3}
              onChange={(e) => setNote(e.target.value)}
              style={{
                width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: "12px",
                backgroundColor: colors.inputBg, border: `1.5px solid ${colors.border}`, color: colors.text,
                fontSize: "14px", fontFamily: font, resize: "none", outline: "none",
              }}
            />

            {error && <div role="alert" style={{ color: colors.danger, fontSize: "13px", fontFamily: font, marginTop: "10px" }}>{error}</div>}

            <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>
              <button onClick={closeReport} disabled={sending} style={{ ...primary(true), backgroundColor: "rgba(255,255,255,0.08)", color: colors.text, flex: 1 }}>
                Cancel
              </button>
              <button onClick={send} disabled={!reason || sending} style={{ ...primary(Boolean(reason) && !sending), flex: 1 }}>
                {sending ? "Sending..." : "Send report"}
              </button>
            </div>
            </>)}
          </>
        )}

        {target && stage === "sent" && (
          <>
            <h2 style={{ fontSize: "18px", fontWeight: "700", color: colors.text, fontFamily: font, margin: "0 0 6px" }}>
              Thanks for telling us
            </h2>
            <div style={{ fontSize: "14px", color: colors.textSecondary, fontFamily: font, lineHeight: 1.55, marginBottom: "16px" }}>
              We review every report within 24 hours and act on anything that breaks Ponytail's rules.
            </div>

            {reason === "self_harm" && <CrisisResources colors={colors} style={{ marginBottom: "16px" }} />}

            {target.username && (
              <div style={{ backgroundColor: colors.inputBg, borderRadius: "14px", padding: "14px", marginBottom: "16px" }}>
                <div style={{ fontSize: "13px", color: colors.textSecondary, fontFamily: font, lineHeight: 1.5, marginBottom: "10px" }}>
                  Don't want to hear from @{target.username}? Blocking hides their posts and stops their messages. They won't be told.
                </div>
                <button
                  onClick={block} disabled={blockState === "blocking" || blockState === "blocked"}
                  style={{
                    padding: "9px 16px", borderRadius: "50px", cursor: blockState === "blocked" ? "default" : "pointer",
                    border: `1.5px solid ${blockState === "blocked" ? colors.teal : colors.danger}`, backgroundColor: "transparent",
                    color: blockState === "blocked" ? colors.teal : colors.danger, fontSize: "13px", fontWeight: "600", fontFamily: font,
                  }}
                >
                  {blockState === "blocked" ? `Blocked @${target.username}` : blockState === "blocking" ? "Blocking..." : `Block @${target.username}`}
                </button>
                {blockState === "failed" && (
                  <div role="alert" style={{ color: colors.danger, fontSize: "12px", fontFamily: font, marginTop: "8px" }}>
                    Couldn't block right now. You can block them from their profile.
                  </div>
                )}
              </div>
            )}

            <button onClick={closeReport} style={primary(true)}>Done</button>
          </>
        )}
      </div>
    </div>
  );
}
