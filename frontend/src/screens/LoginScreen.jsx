import { useState, useEffect } from "react";
import { register, login } from '../services/authService';
import logo from '../assets/images/ponyLogo.png';
import PonytailNotice from '../components/PonytailNotice';
import RemovalRequestPanel from '../components/RemovalRequestPanel';
import { useUI } from '../context/UIContext';


// ─── Colors & Styles ──────────────────────────────────────────────────────────
const colors = {
  bg: "#222222",
  bgDeep: "#222222",
  teal: "#5DEBD7",
  tealDark: "#3ecfba",
  text: "#ffffff",
  muted: "#999999",
  border: "#444444",
  inputBg: "#2c2c2c",
};

const baseStyles = {
  wrapper: {
    minHeight: "100vh",
    width: "100%",        
    backgroundColor: colors.bg,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "'Kanit', sans-serif",
    padding: "20px",
    },
  phone: {
    width: "375px",
    minHeight: "750px",
    backgroundColor: colors.bg,
    borderRadius: "40px",
    boxShadow: "0 40px 120px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.05)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px 32px",
    position: "relative",
    overflow: "hidden",
  },
  logoContainer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    marginBottom: "48px",
    animation: "fadeSlideDown 0.6s ease forwards",
  },
  logoImage: {
    width: "130px",
    height: "130px",
    objectFit: "contain",
    marginBottom: "16px",
  },
  logoText: {
    fontSize: "28px",
    fontWeight: "700",
    color: colors.text,
    letterSpacing: "-0.5px",
    fontFamily: "'Kanit', sans-serif",
    marginBottom: "6px",
  },
  tagline: {
    fontSize: "15px",
    color: colors.text,
    opacity: 0.85,
    fontWeight: "300",
    letterSpacing: "0.2px",
  },
  buttonsContainer: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    animation: "fadeSlideUp 0.6s ease 0.2s forwards",
    opacity: 0,
  },
  formContainer: {
    width: "100%",
    animation: "fadeSlideUp 0.4s ease forwards",
  },
  backBtn: {
    position: "absolute",
    top: "28px",
    left: "28px",
    background: "none",
    border: "none",
    color: colors.muted,
    cursor: "pointer",
    fontSize: "22px",
    padding: "8px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "50%",
    transition: "all 0.2s",
  },
  formTitle: {
    fontSize: "24px",
    fontWeight: "700",
    color: colors.text,
    marginBottom: "8px",
    fontFamily: "'Kanit', sans-serif",
    letterSpacing: "-0.3px",
  },
  formSubtitle: {
    fontSize: "14px",
    color: colors.muted,
    marginBottom: "32px",
    fontFamily: "'Kanit', sans-serif",
  },
  inputGroup: {
    marginBottom: "16px",
  },
  inputLabel: {
    display: "block",
    fontSize: "12px",
    fontWeight: "600",
    color: colors.muted,
    marginBottom: "8px",
    letterSpacing: "0.8px",
    textTransform: "uppercase",
    fontFamily: "'Kanit', sans-serif",
  },
  divider: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    margin: "20px 0",
  },
  dividerLine: {
    flex: 1,
    height: "1px",
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  dividerText: {
    color: colors.muted,
    fontSize: "12px",
    fontFamily: "'Kanit', sans-serif",
  },
  switchText: {
    textAlign: "center",
    color: colors.muted,
    fontSize: "14px",
    marginTop: "20px",
    fontFamily: "'Kanit', sans-serif",
  },
  switchLink: {
    color: colors.teal,
    cursor: "pointer",
    fontWeight: "600",
    background: "none",
    border: "none",
    fontFamily: "'Kanit', sans-serif",
    fontSize: "14px",
    padding: 0,
  },
  forgotBtn: {
    background: "none",
    border: "none",
    color: colors.teal,
    fontSize: "13px",
    cursor: "pointer",
    fontFamily: "'Kanit', sans-serif",
  },
};


// ─── Reusable Input ───────────────────────────────────────────────────────────
// Screen-reader names for the inputs below (placeholders like an example email
// address make poor labels)
const INPUT_LABELS = {
  email: "Email address", password: "Password", username: "Username",
  artistName: "Artist or band name", location: "City",
  genreSearch: "Search genres", subgenreSearch: "Search subgenres", moodSearch: "Search moods",
  soundDescription: "A few words about your sound",
};

const AUTOCOMPLETE = { email: "username", password: "current-password", username: "nickname" };

const PonytailInput = ({ name, focused, onFocus, onBlur, ...props }) => (
  <input
    aria-label={props["aria-label"] ?? INPUT_LABELS[name] ?? props.placeholder}
    // Tells the browser's password manager which box is which, so it fills the
    // sign-in boxes and leaves every other box alone (it used to drop the
    // saved email into the search box). A call can still pass its own.
    autoComplete={AUTOCOMPLETE[name] ?? "off"}
    style={{
      width: "100%",
      padding: "14px 16px",
      borderRadius: "14px",
      backgroundColor: colors.inputBg,
      border: `1.5px solid ${focused === name ? colors.teal : "transparent"}`,
      color: colors.text,
      fontSize: "15px",
      outline: "none",
      transition: "border 0.2s ease, box-shadow 0.2s ease",
      fontFamily: "'Kanit', sans-serif",
      boxSizing: "border-box",
      boxShadow: focused === name ? `0 0 0 4px rgba(93,235,215,0.1)` : "none",
    }}
    onFocus={() => onFocus(name)}
    onBlur={() => onBlur(null)}
    {...props}
  />
);

// ─── Landing Screen ───────────────────────────────────────────────────────────
const LandingScreen = ({ setLocalScreen, setAppScreen }) => {
  const [hovered, setHovered] = useState(null);

  return (
    <>
      <div style={baseStyles.logoContainer}>
        <img src={logo} alt="Ponytail" style={baseStyles.logoImage} />
        <div style={baseStyles.logoText}>ponytail</div>
        <div style={baseStyles.tagline}>the social music platform.</div>
      </div>

      <div style={baseStyles.buttonsContainer}>
        <button
          style={{
            width: "100%", padding: "16px", borderRadius: "50px", border: "none",
            backgroundColor: hovered === "signup" ? colors.tealDark : colors.teal,
            color: "#1a1a1a", fontSize: "16px", fontWeight: "600", cursor: "pointer",
            transition: "all 0.2s ease", letterSpacing: "0.2px",
            transform: hovered === "signup" ? "translateY(-1px)" : "translateY(0)",
            boxShadow: hovered === "signup" ? "0 8px 24px rgba(93,235,215,0.35)" : "0 4px 12px rgba(93,235,215,0.2)",
            fontFamily: "'Kanit', sans-serif",
          }}
          onMouseEnter={() => setHovered("signup")}
          onMouseLeave={() => setHovered(null)}
          onClick={() => setLocalScreen("choose-account-type")}
        >
          Sign up
        </button>


        <button
          style={{
            marginTop: "8px",
            color: hovered === "login" ? colors.text : colors.muted,
            fontSize: "15px", fontWeight: "400", cursor: "pointer",
            transition: "color 0.2s ease", background: "none", border: "none",
            fontFamily: "'Kanit', sans-serif", padding: "8px",
          }}
          onMouseEnter={() => setHovered("login")}
          onMouseLeave={() => setHovered(null)}
          onClick={() => setLocalScreen("login")}
        >
          Log in
        </button>
      </div>
    </>
  );
};

// ─── Account Type Chooser — sits between Landing's "Sign up" and the real signup
// flow, so listener onboarding is completely untouched and musicians get routed to
// their own dedicated onboarding instead. ──
const ChooseAccountTypeScreen = ({ setLocalScreen, setAppScreen }) => {
  const [hovered, setHovered] = useState(null);

  const optionStyle = (key) => ({
    width: "100%", padding: "20px", borderRadius: "18px", textAlign: "left",
    border: `1.5px solid ${hovered === key ? colors.teal : "rgba(255,255,255,0.12)"}`,
    backgroundColor: hovered === key ? "rgba(93,235,215,0.08)" : "transparent",
    cursor: "pointer", transition: "all 0.2s ease",
    display: "flex", flexDirection: "column", gap: "4px",
  });

  return (
    <div style={baseStyles.formContainer}>
      <div style={{ marginTop: "20px" }}>
        <div style={baseStyles.formTitle}>Join Ponytail</div>
        <div style={baseStyles.formSubtitle}>How will you be using the app?</div>

        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <button
            style={optionStyle("listener")}
            onMouseEnter={() => setHovered("listener")}
            onMouseLeave={() => setHovered(null)}
            onClick={() => setAppScreen("onboarding")}
          >
            <span style={{ fontSize: "16px", fontWeight: "600", color: colors.text, fontFamily: "'Kanit', sans-serif" }}>
              I'm a listener
            </span>
            <span style={{ fontSize: "13px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>
              Discover music, build playlists, and follow other listeners
            </span>
          </button>

          <button
            style={optionStyle("musician")}
            onMouseEnter={() => setHovered("musician")}
            onMouseLeave={() => setHovered(null)}
            onClick={() => setAppScreen("musician-onboarding")}
          >
            <span style={{ fontSize: "16px", fontWeight: "600", color: colors.text, fontFamily: "'Kanit', sans-serif" }}>
              I'm an artist
            </span>
            <span style={{ fontSize: "13px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>
              Everything a listener can do, plus upload and share your own music
            </span>
          </button>
        </div>

        <div style={baseStyles.switchText}>
          Already have an account?{" "}
          <button style={baseStyles.switchLink} onClick={() => setLocalScreen("login")}>Log in</button>
        </div>
      </div>
    </div>
  );
};

// ─── Signup Screen ────────────────────────────────────────────────────────────
const SignupScreen = ({ setLocalScreen, showNotice }) => {
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const [form, setForm] = useState({ email: "", password: "", username: "" });

  const handleSignup = async () => {
    try {
      await register(form.email, form.username, form.password);
      setLocalScreen("login");
    } catch (err) {
      if (!err.response) {
        showNotice({ title: "Couldn't reach Ponytail", message: "Check your connection and try again." });
        return;
      }
      const data = err.response?.data || {};
      showNotice({
        title: data.code === 'RATE_LIMITED' ? "Let's take a short break" : "We couldn't create your account",
        message: data.error || "Something went wrong. Please try again.",
      });
    }
  };

  return (
    // Delete this because user is now rerouted to the onboarding process //
    <div style={baseStyles.formContainer}>
      <div style={{ marginTop: "20px" }}>
        <div style={baseStyles.formTitle}>Create account</div>
        <div style={baseStyles.formSubtitle}>Join the social music platform</div>

        <div style={baseStyles.inputGroup}>
          <label style={baseStyles.inputLabel}>Username</label>
          <PonytailInput
            name="username" focused={focused}
            onFocus={setFocused} onBlur={setFocused}
            placeholder="@yourname"
            value={form.username}
            onChange={e => setForm({...form, username: e.target.value})}
          />
        </div>

        <div style={baseStyles.inputGroup}>
          <label style={baseStyles.inputLabel}>Email</label>
          <PonytailInput
            name="email" focused={focused}
            onFocus={setFocused} onBlur={setFocused}
            placeholder="you@example.com" type="email"
            value={form.email}
            onChange={e => setForm({...form, email: e.target.value})}
          />
        </div>

        <div style={baseStyles.inputGroup}>
          <label style={baseStyles.inputLabel}>Password</label>
          <PonytailInput
            name="password" focused={focused}
            onFocus={setFocused} onBlur={setFocused}
            placeholder="Min. 8 characters" type="password" autoComplete="new-password"
            value={form.password}
            onChange={e => setForm({...form, password: e.target.value})}
          />
        </div>

        <button
          style={{
            width: "100%", padding: "16px", borderRadius: "50px", border: "none",
            backgroundColor: hovered === "submit" ? colors.tealDark : colors.teal,
            color: "#1a1a1a", fontSize: "16px", fontWeight: "600", cursor: "pointer",
            transition: "all 0.2s ease", marginTop: "8px",
            transform: hovered === "submit" ? "translateY(-1px)" : "translateY(0)",
            boxShadow: hovered === "submit" ? "0 8px 24px rgba(93,235,215,0.35)" : "0 4px 12px rgba(93,235,215,0.2)",
            fontFamily: "'Kanit', sans-serif",
          }}
          onMouseEnter={() => setHovered("submit")}
          onMouseLeave={() => setHovered(null)}
          onClick={handleSignup}
        >
          Create account
        </button>

        <div style={baseStyles.switchText}>
          Already have an account?{" "}
          <button style={baseStyles.switchLink} onClick={() => setLocalScreen("login")}>Log in</button>
        </div>
      </div>
    </div>
  );
};

// ─── Login Screen ─────────────────────────────────────────────────────────────
const LoginScreen = ({ setLocalScreen, setAppScreen, showNotice }) => {
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const [form, setForm] = useState({ email: "", password: "" });

  const handleLogin = async () => {
    try {
      const data = await login(form.email, form.password);
      // console.log('Logged in successfully:', data.user);
      setAppScreen("home");
    } catch (err) {
      // A wrong email or password comes back as a plain 401 with no details
      const status = err.response?.status;
      const data = typeof err.response?.data === 'object' ? err.response.data : {};
      if (!err.response) {
        showNotice({ title: "Couldn't reach Ponytail", message: "Check your connection and try again." });
      } else if (data.code === 'RATE_LIMITED') {
        showNotice({ title: "Let's take a short break", message: data.error });
      } else if (status >= 500) {
        showNotice({ title: "Something went wrong on our end", message: "Please try again in a moment." });
      } else {
        showNotice({ title: "Couldn't sign you in", message: data.error || "Email or password is incorrect." });
      }
    }
  };

  return (
    <div style={baseStyles.formContainer}>
      <div style={{ marginTop: "20px" }}>
        <div style={baseStyles.formTitle}>Welcome back</div>
        <div style={baseStyles.formSubtitle}>Log in to your account</div>

        <div style={baseStyles.inputGroup}>
          <label style={baseStyles.inputLabel}>Email</label>
          <PonytailInput
            name="email" focused={focused}
            onFocus={setFocused} onBlur={setFocused}
            placeholder="you@example.com" type="email"
            value={form.email}
            onChange={e => setForm({...form, email: e.target.value})}
          />
        </div>

        <div style={baseStyles.inputGroup}>
          <label style={baseStyles.inputLabel}>Password</label>
          <PonytailInput
            name="password" focused={focused}
            onFocus={setFocused} onBlur={setFocused}
            placeholder="Your password" type="password"
            value={form.password}
            onChange={e => setForm({...form, password: e.target.value})}
          />
        </div>

        <div style={{ textAlign: "right", marginBottom: "20px", marginTop: "-8px" }}>
          {/* Password reset isn't built yet (SECURITY_RISKS.md SR-30), so say so
              instead of a button that does nothing */}
          <button
            style={baseStyles.forgotBtn}
            onClick={() => showNotice({
              title: "Password reset is on its way",
              message: "Resetting your password from the app is coming soon. Until then, the Ponytail team can help you get back into your account.",
            })}
          >
            Forgot password?
          </button>
        </div>

        <button
          style={{
            width: "100%", padding: "16px", borderRadius: "50px", border: "none",
            backgroundColor: hovered === "submit" ? colors.tealDark : colors.teal,
            color: "#1a1a1a", fontSize: "16px", fontWeight: "600", cursor: "pointer",
            transition: "all 0.2s ease", marginTop: "8px",
            transform: hovered === "submit" ? "translateY(-1px)" : "translateY(0)",
            boxShadow: hovered === "submit" ? "0 8px 24px rgba(93,235,215,0.35)" : "0 4px 12px rgba(93,235,215,0.2)",
            fontFamily: "'Kanit', sans-serif",
          }}
          onMouseEnter={() => setHovered("submit")}
          onMouseLeave={() => setHovered(null)}
          onClick={handleLogin}
        >
          Log in
        </button>

        <div style={baseStyles.switchText}>
          Don't have an account?{" "}
          <button style={baseStyles.switchLink} onClick={() => setLocalScreen("choose-account-type")}>Sign up</button>
        </div>
      </div>
    </div>
  );
};

// ─── Root Auth Component ──────────────────────────────────────────────────────
export default function AuthScreen({ setScreen: setAppScreen }) {
  const [localScreen, setLocalScreen] = useState("landing");
  const [notice, setNotice] = useState(null);   // in-app sheet instead of alert()
  // Intimate image removal requests: open to anyone, so linked from the first
  // screens, before signing in (TAKE IT DOWN Act notice)
  const [removalOpen, setRemovalOpen] = useState(false);

  // Signed out because another tab switched accounts or signed out (SR-51)
  const { signedOutNotice, clearSignedOutNotice } = useUI();
  useEffect(() => {
    if (signedOutNotice) { setNotice(signedOutNotice); clearSignedOutNotice(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedOutNotice]);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Kanit', sans-serif; }
        body { background: #222222; }
        @keyframes fadeSlideUp {
            from { opacity: 0; transform: translateY(16px); }
            to { opacity: 1; transform: translateY(0); }
        }
        @keyframes wave {
            from { transform: scaleY(0.3); }
            to { transform: scaleY(1); }
        }
        ::-webkit-scrollbar { display: none; }
      `}</style>
      <div style={baseStyles.wrapper}>
        <div style={baseStyles.phone}>
          {localScreen === "landing" && (
            <LandingScreen
              setLocalScreen={setLocalScreen}
              setAppScreen={setAppScreen}
            />
          )}
          {localScreen === "login" && (
            <LoginScreen
              setLocalScreen={setLocalScreen}
              setAppScreen={setAppScreen}
              showNotice={setNotice}
            />
          )}
          {localScreen === "choose-account-type" && (
            <ChooseAccountTypeScreen
              setLocalScreen={setLocalScreen}
              setAppScreen={setAppScreen}
            />
          )}

          {(localScreen === "landing" || localScreen === "login") && (
            <button
              onClick={() => setRemovalOpen(true)}
              style={{
                position: "absolute", bottom: "16px", left: 0, right: 0, margin: "0 auto",
                background: "none", border: "none", cursor: "pointer",
                color: colors.muted, fontSize: "12px", fontFamily: "'Kanit', sans-serif", textDecoration: "underline",
              }}
            >
              Report an intimate image shared without consent
            </button>
          )}
          <RemovalRequestPanel isOpen={removalOpen} onClose={() => setRemovalOpen(false)} />

          <PonytailNotice
            isOpen={!!notice}
            onClose={() => setNotice(null)}
            title={notice?.title}
            message={notice?.message}
          />
        </div>
      </div>
    </>
  );
}