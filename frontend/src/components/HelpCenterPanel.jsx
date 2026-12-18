import { useState } from "react";
import { SUPPORT_EMAIL, COPYRIGHT_EMAIL } from "../constants/legal";
import RemovalRequestPanel, { REMOVAL_NOTICE } from "./RemovalRequestPanel";
import CrisisResources from "./CrisisResources";
import { pressable } from '../utils/a11y';

// ─── Colors — matches SettingsPanel.jsx / EditProfilePanel.jsx's palette ───────
const colors = {
  bg: "#222222",
  bgCard: "#2a2a2a",
  bgCardHover: "#303030",
  teal: "#5DEBD7",
  tealGlow: "rgba(93,235,215,0.15)",
  text: "#ffffff",
  textSecondary: "#bbbbbb",
  muted: "#999999",
  border: "rgba(255,255,255,0.07)",
};

// ─── Icons ────────────────────────────────────────────────────────────────────
const ChevronLeft = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M15 18l-6-6 6-6" stroke={colors.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ChevronDown = ({ open }) => (
  <svg
    width="16" height="16" viewBox="0 0 24 24" fill="none"
    style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease", flexShrink: 0 }}
  >
    <path d="M6 9l6 6 6-6" stroke={colors.teal} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ─── FAQ content — grouped the same way the source doc is: an intro line, five
// topic sections of question/answer pairs, then a closing contact block. ──
const INTRO = "Ponytail is built by musicians, for musicians. If something feels off, confusing, or just plain broken, tell us — that's how we fix things. This page covers the questions we get most.";

// Every answer here must describe the app as it actually works today. Planned
// features are labelled as plans, never as things a person can already use: a
// help page that promises prices, dashboards or payouts that don't exist is a
// misleading claim once the app is public. Update this list when features ship.
const FAQ_SECTIONS = [
  {
    section: "Getting Started",
    items: [
      {
        q: "How do I make an account?",
        a: "Tap “Sign Up” and choose whether you're joining as a listener or a musician. You need to be at least 13 to use Ponytail.",
      },
      {
        q: "Is Ponytail free?",
        a: "Yes. Listening is free right now, and musicians never pay to upload. We're planning a free plan with ads and a paid ad-free plan. We'll announce the prices and terms before anyone is charged anything.",
      },
      {
        q: "Can I use Ponytail on more than one device?",
        a: "Yes. Your playlists, library, and settings are saved to your account, so they're there wherever you sign in.",
      },
    ],
  },
  {
    section: "Payments and Payouts",
    items: [
      {
        q: "How do musicians get paid?",
        a: "Right now, through tips: listeners can send an artist a tip from any of their tracks. Before you pay, the tip screen shows exactly how much the artist receives after the card processing fee.",
      },
      {
        q: "When do payouts happen?",
        a: "Payouts aren't live yet. When they launch, we plan to send them monthly once your balance reaches $10, with smaller balances rolling over to the next month.",
      },
      {
        q: "How will subscription money be shared?",
        a: "When subscriptions launch, we plan to split each subscriber's payment based on who they actually listened to, instead of pooling everyone's money and dividing it by total plays. If you streamed an artist 40 times this month, more of your subscription would go to them. We'll publish the details before subscriptions start.",
      },
    ],
  },
  {
    section: "Finding Music",
    items: [
      {
        q: "How does discovery work on Ponytail?",
        a: "You choose what shapes it. In Search > Discovery, pick the genres and places you want to explore, including music from near you. Radio stations can be built around an artist and styled your way. Recommendations come from simple matching on genre, place, and what you've played, not from an engagement algorithm.",
      },
      {
        q: "Why can't I find a song I know is on Ponytail?",
        a: "Try searching for the artist's name, then look on their page. If it's still missing, the artist may have removed it.",
      },
    ],
  },
  {
    section: "Uploading Music (For Musicians)",
    items: [
      {
        q: "How do I upload a track?",
        a: "From a musician account, go to My Music and tap “+ Upload.” Add the audio file and a title, plus an album name and cover art if you like. Your track appears on Ponytail right away.",
      },
      {
        q: "Do I keep the rights to my music?",
        a: "Yes. Uploading doesn't transfer ownership and isn't exclusive, so you can release the same music anywhere else. You're only giving Ponytail permission to stream it in the app (see the Terms of Service). Please upload only music you have the rights to.",
      },
      {
        q: "Can I remove a track after uploading it?",
        a: "Yes, anytime, from My Music. It's removed from Ponytail right away, including from other people's playlists.",
      },
    ],
  },
  {
    section: "Copyright",
    items: [
      {
        q: "Someone uploaded my music. How do I get it removed?",
        a: `Send a copyright notice to ${COPYRIGHT_EMAIL}. Include: your signature (typing your full name is fine); the work you own; a link to the track on Ponytail; your name, address, phone number, and email; a statement that you believe in good faith the use isn't authorized by you, your agent, or the law; and a statement that your notice is accurate and, under penalty of perjury, that you're the owner or authorized to act for them. We remove the track once we have a complete notice. You can also tap Report on the track, but a full notice is what lets us act on a copyright claim.`,
      },
      {
        q: "My track was removed for copyright. What can I do?",
        a: `If you believe it was a mistake, send a counter-notice to ${COPYRIGHT_EMAIL}. Include: your signature; the track that was removed; a statement under penalty of perjury that you believe in good faith it was removed by mistake or misidentification; your name, address, and phone number; and a statement that you consent to the federal district court for your address and will accept service from the person who sent the notice. We send it to them, and unless they tell us they've gone to court, we put the track back 10 to 14 business days later.`,
      },
      {
        q: "What happens if I keep getting copyright notices?",
        a: "Each notice that isn't successfully disputed counts against your account. After three, the account is closed (Terms of Service, section 5). False notices or counter-notices can make the sender liable for damages.",
      },
    ],
  },
  {
    section: "Account and Privacy",
    items: [
      {
        q: "How do I change my email or password?",
        a: "To change your password, go to Settings > Change Password. Changing your email isn't available in the app yet, so email us and we'll help.",
      },
      {
        q: "How do I delete my account?",
        a: "Settings > Delete Account. This is permanent: your profile, playlists, posts, messages, listening history, and (if you're a musician) uploaded tracks are deleted.",
      },
      {
        q: "Does Ponytail sell my data?",
        a: "No. We use your listening activity to run your recommendations and stations, and nothing else. The Privacy Policy has the full details.",
      },
    ],
  },
];

// ─── One collapsible question/answer row — collapsed by default, since five
// sections of open text would otherwise make this page unnavigable. Tapping
// the question toggles just that row. ──
const FAQItem = ({ q, a }) => {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderBottom: `1px solid ${colors.border}` }}>
      <div
        {...pressable(() => setOpen(o => !o))}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px",
          padding: "14px 4px", cursor: "pointer",
        }}
      >
        <div style={{
          fontSize: "14px", fontWeight: "600", color: colors.text,
          fontFamily: "'Kanit', sans-serif", lineHeight: 1.4,
        }}>
          {q}
        </div>
        <ChevronDown open={open} />
      </div>
      {open && (
        <div style={{
          fontSize: "13px", color: colors.textSecondary, fontFamily: "'Kanit', sans-serif",
          lineHeight: 1.6, padding: "0 4px 16px",
        }}>
          {a}
        </div>
      )}
    </div>
  );
};

// ─── Help Center Panel — slides in over the settings list, same nested-panel
// pattern as EditProfilePanel/ChangePasswordPanel. Structured as a standard
// grouped FAQ/accordion (industry-standard for a help center) rather than a
// bottom sheet, since this is reference content someone might revisit and
// scroll through at length, not a one-off confirmation. ──
export default function HelpCenterPanel({ isOpen, onClose }) {
  const [removalOpen, setRemovalOpen] = useState(false);
  return (
    <div style={{
      position: "absolute", inset: 0, zIndex: 5,
      backgroundColor: colors.bg,
      transform: isOpen ? "translateX(0)" : "translateX(100%)",
      transition: "transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)",
      display: "flex", flexDirection: "column",
      pointerEvents: isOpen ? "all" : "none",
    }}>
      {/* Header */}
      <div style={{
        padding: "48px 20px 16px",
        borderBottom: `1px solid ${colors.border}`,
        display: "flex", alignItems: "center", gap: "12px",
        flexShrink: 0,
      }}>
        <button aria-label="Back"
          onClick={onClose}
          style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", display: "flex" }}
        >
          <ChevronLeft />
        </button>
        <div style={{ fontSize: "18px", fontWeight: "700", color: colors.text, fontFamily: "'Kanit', sans-serif", letterSpacing: "-0.3px" }}>
          Help Center
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 20px 8px" }}>
        <div style={{
          fontSize: "16px", fontWeight: "700", color: colors.text,
          fontFamily: "'Kanit', sans-serif", marginBottom: "10px", letterSpacing: "-0.2px",
        }}>
          Ponytail Help Center
        </div>
        <div style={{
          fontSize: "13px", color: colors.textSecondary, fontFamily: "'Kanit', sans-serif",
          lineHeight: 1.6, marginBottom: "26px",
        }}>
          {INTRO}
        </div>

        {FAQ_SECTIONS.map((group, gi) => (
          <div key={gi} style={{ marginBottom: "22px" }}>
            <div style={{
              fontSize: "11px", fontWeight: "600", color: colors.teal,
              fontFamily: "'Kanit', sans-serif", letterSpacing: "0.8px",
              textTransform: "uppercase", marginBottom: "4px",
            }}>
              {group.section}
            </div>
            {group.items.map((item, ii) => (
              <FAQItem key={ii} q={item.q} a={item.a} />
            ))}
          </div>
        ))}

        {/* Intimate images shared without consent: the notice the TAKE IT DOWN Act
        requires, always visible like the crisis resources below, with the way
        to ask for removal (also on the sign-in screen, for people without an
        account). */}
        <div style={{ backgroundColor: colors.bgCard, borderRadius: "14px", padding: "18px", marginBottom: "16px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: "700", color: colors.text, fontFamily: "'Kanit', sans-serif", margin: "0 0 8px" }}>
            Intimate images shared without consent
          </h3>
          {REMOVAL_NOTICE.slice(0, 2).map((p) => (
            <div key={p.slice(0, 20)} style={{ fontSize: "13px", color: colors.textSecondary, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, marginBottom: "10px" }}>{p}</div>
          ))}
          <button
            onClick={() => setRemovalOpen(true)}
            style={{
              padding: "10px 16px", borderRadius: "50px", border: `1.5px solid ${colors.teal}`, background: "none",
              color: colors.teal, fontSize: "13px", fontWeight: "600", fontFamily: "'Kanit', sans-serif", cursor: "pointer",
            }}
          >
            Request removal
          </button>
        </div>

        {/* Crisis resources — always visible, not tucked inside an accordion, so
        someone who needs it doesn't have to hunt for it. */}
        <CrisisResources colors={colors} style={{ marginBottom: "16px" }} />

        {/* Still Stuck? — closing contact block, styled as a card rather than
        another accordion row since it's a call to action, not a Q&A. */}
        <div style={{
          backgroundColor: colors.bgCard, borderRadius: "14px",
          padding: "18px", marginBottom: "24px",
        }}>
          <div style={{
            fontSize: "14px", fontWeight: "700", color: colors.text,
            fontFamily: "'Kanit', sans-serif", marginBottom: "8px",
          }}>
            Still Stuck?
          </div>
          <div style={{
            fontSize: "13px", color: colors.textSecondary, fontFamily: "'Kanit', sans-serif",
            lineHeight: 1.6, marginBottom: "12px",
          }}>
            Email us at{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              style={{ color: colors.teal, textDecoration: "none", fontWeight: "600" }}
            >
              {SUPPORT_EMAIL}
            </a>
            . We're a small team, but we read everything, and if enough people flag the same problem, it jumps the queue.
          </div>
        </div>
      </div>
      <RemovalRequestPanel isOpen={removalOpen} onClose={() => setRemovalOpen(false)} />
    </div>
  );
}
