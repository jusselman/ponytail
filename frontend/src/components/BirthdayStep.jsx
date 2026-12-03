import { useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TERMS_URL, PRIVACY_URL, MIN_SIGNUP_AGE } from "../constants/legal";

// ─── Signup step: date of birth ───────────────────────────────────────────────
// The first step of both signup flows, before any email is collected, so
// nothing is gathered from a child under 13 (COPPA). The question is neutral:
// no default year and no hint of the cutoff, as the FTC recommends. Someone
// under 13 is stopped here, and this device remembers it for a day so going
// back and picking an older year doesn't get around it. The server checks the
// age again at signup. Also carries the Terms / Privacy Policy agreement line.
// Each signup screen passes in its own NextButton and colors, like UsernameStep.

const font = "'Kanit', sans-serif";
const BLOCK_KEY = "ponytail_signup_age_block";
const BLOCK_MS = 24 * 60 * 60 * 1000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

// Whole years between a YYYY-MM-DD birth date and today
export const ageFrom = (birthDate, today = new Date()) => {
  const [y, m, d] = birthDate.split("-").map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
};

const daysIn = (year, month) => new Date(year || 2000, month, 0).getDate();
const pad = (n) => String(n).padStart(2, "0");

const LegalLink = ({ url, children, colors }) => (url
  ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: colors.teal, textDecoration: "underline" }}>{children}</a>
  : <span style={{ color: colors.text, fontWeight: 600 }}>{children}</span>);

export default function BirthdayStep({ birthDate, setBirthDate, onNext, NextButton, colors }) {
  const [initial] = useState(() => (birthDate ? birthDate.split("-").map(Number) : [null, null, null]));
  const [year, setYear] = useState(initial[0] || "");
  const [month, setMonth] = useState(initial[1] || "");
  const [day, setDay] = useState(initial[2] || "");
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState(null);

  // A recent under-age attempt on this device keeps the step closed
  useEffect(() => {
    AsyncStorage.getItem(BLOCK_KEY)
      .then((at) => { if (at && Date.now() - Number(at) < BLOCK_MS) setBlocked(true); })
      .catch(() => {});
  }, []);

  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 121 }, (_, i) => thisYear - i);
  const dayCount = daysIn(Number(year), Number(month) || 1);
  const days = Array.from({ length: dayCount }, (_, i) => i + 1);
  const complete = year && month && day;

  const handleNext = () => {
    if (!complete) return;
    const value = `${year}-${pad(month)}-${pad(Math.min(day, dayCount))}`;
    if (new Date(`${value}T00:00:00`) > new Date()) { setError("Please enter your real date of birth."); return; }
    if (ageFrom(value) < MIN_SIGNUP_AGE) {
      AsyncStorage.setItem(BLOCK_KEY, String(Date.now())).catch(() => {});
      setBirthDate("");
      setBlocked(true);
      return;
    }
    setError(null);
    setBirthDate(value);
    onNext();
  };

  const select = {
    flex: 1, minWidth: 0, padding: "14px 10px", borderRadius: "6px",
    backgroundColor: colors.inputBg, border: "1.5px solid #FFFFFF",
    color: colors.text, fontSize: "15px", fontFamily: font, outline: "none",
  };

  if (blocked) {
    return (
      <div style={{ width: "100%", animation: "fadeSlideUp 0.4s ease forwards" }}>
        <div style={{ fontSize: "22px", fontWeight: "600", color: colors.text, fontFamily: font, marginBottom: "12px", lineHeight: 1.3 }}>
          Sorry, you can't create a Ponytail account.
        </div>
        <div style={{ fontSize: "14px", color: colors.muted || "#aaa", fontFamily: font, lineHeight: 1.5 }}>
          Thanks for your interest in Ponytail. We hope to see you here in the future.
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", animation: "fadeSlideUp 0.4s ease forwards" }}>
      <h2 style={{ fontSize: "22px", fontWeight: "600", color: colors.text, fontFamily: font, margin: "0 0 8px", letterSpacing: "-0.2px", lineHeight: 1.3 }}>
        When's your birthday?
      </h2>
      <div style={{ fontSize: "13px", color: colors.muted || "#aaa", fontFamily: font, marginBottom: "20px" }}>
        This won't be shown on your profile.
      </div>

      <div style={{ display: "flex", gap: "8px" }}>
        <select aria-label="Month" style={select} value={month} onChange={(e) => { setMonth(Number(e.target.value) || ""); setError(null); }}>
          <option value="">Month</option>
          {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select>
        <select aria-label="Day" style={{ ...select, flex: 0.6 }} value={day} onChange={(e) => { setDay(Number(e.target.value) || ""); setError(null); }}>
          <option value="">Day</option>
          {days.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select aria-label="Year" style={{ ...select, flex: 0.8 }} value={year} onChange={(e) => { setYear(Number(e.target.value) || ""); setError(null); }}>
          <option value="">Year</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {error && (
        <div role="alert" style={{ color: "#ff6b6b", fontSize: "13px", fontFamily: font, marginTop: "10px", marginLeft: "2px" }}>
          {error}
        </div>
      )}

      <div style={{ marginTop: "24px" }}>
        <NextButton onPress={handleNext} disabled={!complete} />
      </div>

      <div style={{ fontSize: "12px", color: colors.muted || "#aaa", fontFamily: font, lineHeight: 1.5, marginTop: "16px" }}>
        By tapping Next, you agree to Ponytail's{" "}
        <LegalLink url={TERMS_URL} colors={colors}>Terms of Service</LegalLink> and acknowledge the{" "}
        <LegalLink url={PRIVACY_URL} colors={colors}>Privacy Policy</LegalLink>.
      </div>
    </div>
  );
}
