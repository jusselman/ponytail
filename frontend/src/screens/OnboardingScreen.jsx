import { useState, useRef, useEffect } from "react";
import { register, updateProfile } from '../services/authService';
import UsernameStep from '../components/UsernameStep';
import BirthdayStep from '../components/BirthdayStep';
import MiniPlayer from '../components/MiniPlayer';
import FooterNav from '../components/FooterNav';
import PonytailNotice from '../components/PonytailNotice';
import { pressable } from '../utils/a11y';

// ─── Colors ───────────────────────────────────────────────────────────────────
const colors = {
  bg: "#222222",
  teal: "#5DEBD7",
  tealDark: "#3ecfba",
  tealGlow: "rgba(93,235,215,0.15)",
  text: "#ffffff",
  muted: "#999999",
  inputBg: "#2c2c2c",
};

// ─── Next Button ──────────────────────────────────────────────────────────────
const NextButton = ({ onPress, label = "Next", disabled = false }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <div style={{ display: "flex", justifyContent: "flex-end" }}>
      <button
        onClick={onPress}
        disabled={disabled}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          padding: "10px 24px",
          borderRadius: "50px",
          border: "none",
          backgroundColor: disabled
            ? "rgba(93,235,215,0.3)"
            : hovered ? colors.tealDark : colors.teal,
          color: disabled ? "rgba(26,26,26,0.5)" : "#1a1a1a",
          fontSize: "15px",
          fontWeight: "600",
          cursor: disabled ? "not-allowed" : "pointer",
          transition: "all 0.2s ease",
          transform: hovered && !disabled ? "translateY(-1px)" : "translateY(0)",
          boxShadow: hovered && !disabled
            ? "0 8px 24px rgba(93,235,215,0.35)"
            : "0 4px 12px rgba(93,235,215,0.2)",
          fontFamily: "'Kanit', sans-serif",
          letterSpacing: "0.2px",
        }}
      >
        {label}
      </button>
    </div>
  );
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

const AUTOCOMPLETE = { email: "email", password: "new-password", username: "nickname" };

const PonytailInput = ({ name, focused, onFocus, onBlur, style, ...props }) => (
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
      ...style,
    }}
    onFocus={() => onFocus(name)}
    onBlur={() => onBlur(null)}
    {...props}
  />
);

// ─── Step 1: Email ────────────────────────────────────────────────────────────
const EmailStep = ({ email, setEmail, onNext }) => {
  const [focused, setFocused] = useState(null);
  const [error, setError] = useState(null);

  const handleNext = () => {
    if (!email || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    setError(null);
    onNext();
  };

  return (
    <div style={{ width: "100%", animation: "fadeSlideUp 0.4s ease forwards" }}>
      <div style={{
        fontSize: "22px", fontWeight: "600", color: colors.text,
        fontFamily: "'Kanit', sans-serif", marginBottom: "28px",
        letterSpacing: "-0.2px", lineHeight: 1.3,
      }}>
        Enter your email address:
      </div>
      <PonytailInput
        name="email" focused={focused}
        onFocus={setFocused} onBlur={setFocused}
        placeholder="j.lebowski@yahoo.com" type="email"
        value={email}
        onChange={e => { setEmail(e.target.value); setError(null); }}
      />
      {error && (
        <div role="alert" style={{ color: "#ff6b6b", fontSize: "13px", fontFamily: "'Kanit', sans-serif", marginTop: "8px", marginLeft: "4px" }}>
          {error}
        </div>
      )}
      <div style={{ marginTop: "24px" }}>
        <NextButton onPress={handleNext} disabled={!email} />
      </div>
    </div>
  );
};

// ─── Step 2: Password ─────────────────────────────────────────────────────────
const PasswordStep = ({ password, setPassword, onNext, loading }) => {
  const [focused, setFocused] = useState(null);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(null);

  const handleNext = () => {
    if (!password || password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirm) { setError("Passwords don't match. Please try again."); return; }
    setError(null);
    onNext();
  };

  const inputStyle = (name) => ({
    width: "100%", padding: "14px 16px", borderRadius: "6px",
    backgroundColor: colors.inputBg, border: `1.5px solid #FFFFFF`,
    color: colors.text, fontSize: "15px", outline: "none",
    transition: "box-shadow 0.2s ease", fontFamily: "'Kanit', sans-serif",
    boxSizing: "border-box",
    boxShadow: focused === name ? `0 0 0 3px rgba(93,235,215,0.15)` : "none",
  });

  return (
    <div style={{ width: "100%", animation: "fadeSlideUp 0.4s ease forwards" }}>
      <div style={{ fontSize: "22px", fontWeight: "600", color: colors.text, fontFamily: "'Kanit', sans-serif", marginBottom: "12px", letterSpacing: "-0.2px", lineHeight: 1.3 }}>
        Enter a password:
      </div>
      <input autoComplete="new-password" aria-label="Password" style={inputStyle("password")} placeholder="" type="password" value={password}
        onChange={e => { setPassword(e.target.value); setError(null); }}
        onFocus={() => setFocused("password")} onBlur={() => setFocused(null)} />

      <div style={{ fontSize: "22px", fontWeight: "600", color: colors.text, fontFamily: "'Kanit', sans-serif", marginBottom: "12px", marginTop: "28px", letterSpacing: "-0.2px", lineHeight: 1.3 }}>
        One more time:
      </div>
      <input autoComplete="new-password" aria-label="Confirm password" style={inputStyle("confirm")} placeholder="" type="password" value={confirm}
        onChange={e => { setConfirm(e.target.value); setError(null); }}
        onFocus={() => setFocused("confirm")} onBlur={() => setFocused(null)} />

      {error && (
        <div role="alert" style={{ color: "#ff6b6b", fontSize: "13px", fontFamily: "'Kanit', sans-serif", marginTop: "10px", marginLeft: "2px" }}>
          {error}
        </div>
      )}
      <div style={{ marginTop: "24px" }}>
        <NextButton onPress={handleNext} label={loading ? "Creating account..." : "Next"} disabled={!password || !confirm || loading} />
      </div>
    </div>
  );
};

// ─── Step 3: Favorite Artists — now powered by local seed_tracks DB ───────────
const FavoriteArtistsStep = ({ onNext, loading }) => {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [selected, setSelected] = useState([]);
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);
  const debounceRef = useRef(null);

  const searchArtists = async (q) => {
    if (!q || q.length < 2) { setSuggestions([]); return; }
    setSearching(true);
    try {
      const res = await fetch(
        `http://localhost:5000/api/auth/artists/search?q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      setSuggestions(data.artists || []);
    } catch (err) {
      console.log('Artist search error:', err);
      setSuggestions([]);
    } finally {
      setSearching(false);
    }
  };

  const handleQueryChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchArtists(val), 300);
  };

  const handleSelect = (artist) => {
    if (selected.length >= 3 || selected.some(a => a.id === artist.id)) return;
    setSelected([...selected, artist]);
    setQuery("");
    setSuggestions([]);
  };

  const handleKeyDown = (e) => {
    if ((e.key === "Enter" || e.key === "Tab") && query.trim()) {
      e.preventDefault();
      // Allow manual entry if no suggestions match
      const manual = {
        id: "manual-" + Date.now(),
        name: query.trim(),
        genre: null,
        coverUrl: null,
      };
      handleSelect(manual);
    }
  };

  return (
    <div style={{ width: "100%", animation: "fadeSlideUp 0.4s ease forwards" }}>
      <div style={{
        fontSize: "22px", fontWeight: "600", color: colors.text,
        fontFamily: "'Kanit', sans-serif", marginBottom: "8px",
        letterSpacing: "-0.2px", lineHeight: 1.3,
      }}>
        Give us three of your favorite bands or artists:
      </div>
      <div style={{ fontSize: "13px", color: colors.muted, fontFamily: "'Kanit', sans-serif", marginBottom: "24px" }}>
        Type to search, or press Enter to add any artist
      </div>

      {/* ── Selected tags ── */}
      {selected.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" }}>
          {selected.map(artist => (
            <div key={artist.id} style={{
              display: "flex", alignItems: "center", gap: "6px",
              backgroundColor: colors.tealGlow, border: `1px solid ${colors.teal}`,
              borderRadius: "6px", padding: "6px 12px",
            }}>
              <span style={{ fontSize: "13px", fontWeight: "600", color: colors.teal, fontFamily: "'Kanit', sans-serif" }}>
                {artist.name}
              </span>
              {artist.genre && (
                <span style={{ fontSize: "11px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>
                  · {artist.genre}
                </span>
              )}
              <button
                onClick={() => setSelected(selected.filter(a => a.id !== artist.id))}
                style={{ background: "none", border: "none", color: colors.teal, cursor: "pointer", fontSize: "14px", padding: "0 2px", lineHeight: 1 }}
              >×</button>
            </div>
          ))}
        </div>
      )}

      {/* ── Search input ── */}
      {selected.length < 3 && (
        <div style={{ position: "relative" }}>
          <input autoComplete="off" aria-label="Search for an artist you like"
            style={{
              width: "100%", padding: "14px 16px", borderRadius: "6px",
              backgroundColor: colors.inputBg, border: `1.5px solid #FFFFFF`,
              color: colors.text, fontSize: "15px", outline: "none",
              fontFamily: "'Kanit', sans-serif", boxSizing: "border-box",
              boxShadow: focused ? `0 0 0 3px rgba(93,235,215,0.15)` : "none",
              transition: "box-shadow 0.2s ease",
            }}
            placeholder={`Artist ${selected.length + 1} of 3...`}
            value={query}
            onChange={handleQueryChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
          />

          {/* ── Suggestions dropdown ── */}
          {suggestions.length > 0 && focused && (
            <div style={{
              position: "absolute", top: "100%", left: 0, right: 0,
              backgroundColor: "#2c2c2c", border: `1px solid rgba(255,255,255,0.15)`,
              borderRadius: "6px", marginTop: "4px", zIndex: 100, overflow: "hidden",
              maxHeight: "220px", overflowY: "auto",
            }}>
              {suggestions.map((artist, i) => (
                <div
                  key={artist.id}
                  onMouseDown={() => handleSelect(artist)}
                  style={{
                    padding: "12px 16px", cursor: "pointer",
                    borderBottom: i < suggestions.length - 1 ? `1px solid rgba(255,255,255,0.07)` : "none",
                    transition: "background 0.15s ease",
                    display: "flex", alignItems: "center", gap: "10px",
                  }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = "#383838"}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}
                >
                  {/* Album art thumbnail */}
                  {artist.coverUrl ? (
                    <img
                      src={artist.coverUrl}
                      alt={artist.name}
                      style={{ width: 32, height: 32, borderRadius: "4px", objectFit: "cover", flexShrink: 0 }}
                    />
                  ) : (
                    <div style={{
                      width: 32, height: 32, borderRadius: "4px", flexShrink: 0,
                      background: `linear-gradient(135deg, hsl(${artist.name.charCodeAt(0) * 37 % 360}, 50%, 35%), hsl(${(artist.name.charCodeAt(0) * 37 + 40) % 360}, 40%, 25%))`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: "11px", fontWeight: "700", color: "#fff", fontFamily: "'Kanit', sans-serif",
                    }}>
                      {artist.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "14px", fontWeight: "600", color: colors.text, fontFamily: "'Kanit', sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {artist.name}
                    </div>
                    {artist.genre && (
                      <div style={{ fontSize: "11px", color: colors.muted, fontFamily: "'Kanit', sans-serif", marginTop: "2px" }}>
                        {artist.genre}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {searching && (
            <div style={{ position: "absolute", right: "14px", top: "50%", transform: "translateY(-50%)", fontSize: "12px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>
              searching...
            </div>
          )}
        </div>
      )}

      <div style={{ marginTop: "28px" }}>
        <NextButton
          onPress={() => onNext(selected)}
          label={loading ? "Saving..." : "Next"}
          disabled={selected.length < 3 || loading}
        />
      </div>
    </div>
  );
};

// ─── Slide 4: Intro ───────────────────────────────────────────────────────────
const IntroSlide = ({ onNext, onSwipeUp }) => {
  const touchStartY = useRef(null);
  const mouseStartY = useRef(null);

  const handleTouchStart = (e) => { touchStartY.current = e.touches[0].clientY; };
  const handleTouchEnd = (e) => {
    if (touchStartY.current === null) return;
    if (touchStartY.current - e.changedTouches[0].clientY > 50) onSwipeUp();
    touchStartY.current = null;
  };
  const handleMouseDown = (e) => { mouseStartY.current = e.clientY; };
  const handleMouseUp = (e) => {
    if (mouseStartY.current === null) return;
    if (mouseStartY.current - e.clientY > 50) onSwipeUp();
    mouseStartY.current = null;
  };

  return (
    <div
      style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", animation: "fadeSlideUp 0.5s ease forwards", userSelect: "none" }}
      onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown} onMouseUp={handleMouseUp}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginBottom: "40px" }}>
        <p style={{ fontSize: "16px", fontWeight: "400", color: colors.text, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>
          {"     While we put together a starting collection for you, let's take a brief dive into what Ponytail is all about."}
        </p>
        <p style={{ fontSize: "16px", fontWeight: "400", color: colors.text, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>
          {"     Ponytail is created by artists, for artists."}
        </p>
        <p style={{ fontSize: "16px", fontWeight: "400", color: colors.text, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>
          {"     The way we music is a bit... "}
          <em>different</em>
          {". But we think you're gonna love it."}
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        <div style={{ textAlign: "center" }}>
          <span style={{ fontSize: "14px", color: colors.muted, fontFamily: "'Kanit', sans-serif", fontStyle: "italic", lineHeight: 1.5 }}>
            Swipe up to learn more, or tap the Next button to jump straight into the app.
          </span>
        </div>
        <div
          {...pressable(onSwipeUp, { label: "Learn more" })}
          onMouseDown={e => e.stopPropagation()}
          onMouseUp={e => e.stopPropagation()}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", animation: "chevronPulse 1.5s ease-in-out infinite", cursor: "pointer", padding: "8px" }}
        >
          {[0, 1, 2].map(i => (
            <svg key={i} width="24" height="14" viewBox="0 0 24 14" fill="none" style={{ opacity: 1 - i * 0.25 }}>
              <path d="M2 12L12 2L22 12" stroke="#5DEBD7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ))}
          <span style={{ fontSize: "11px", color: colors.muted, fontFamily: "'Kanit', sans-serif", marginTop: "4px", letterSpacing: "0.5px" }}>
            swipe up
          </span>
        </div>
        <div onMouseDown={e => e.stopPropagation()} onMouseUp={e => e.stopPropagation()}>
          <NextButton onPress={onNext} label="Next" />
        </div>
      </div>
    </div>
  );
};

// ─── Slide 5: Artist Background ───────────────────────────────────────────────
const ArtistSlide = ({ artist, onSwipeUp }) => {
  const audioRef = useRef(null);
  const touchStartY = useRef(null);
  const mouseStartY = useRef(null);

  // ── Auto-play dummy.mp3 when slide mounts ──
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = 0.5;
      audioRef.current.play().catch(() => console.log('Autoplay blocked — needs user interaction first'));
    }
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  const handleTouchStart = (e) => { touchStartY.current = e.touches[0].clientY; };
  const handleTouchEnd = (e) => {
    if (touchStartY.current === null) return;
    if (touchStartY.current - e.changedTouches[0].clientY > 50) onSwipeUp();
    touchStartY.current = null;
  };
  const handleMouseDown = (e) => { mouseStartY.current = e.clientY; };
  const handleMouseUp = (e) => {
    if (mouseStartY.current === null) return;
    if (mouseStartY.current - e.clientY > 50) onSwipeUp();
    mouseStartY.current = null;
  };

  return (
    <div
      style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", animation: "fadeSlideUp 0.5s ease forwards", userSelect: "none" }}
      onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown} onMouseUp={handleMouseUp}
    >
      {/* ── Hidden audio ── */}
      <audio ref={audioRef} src="http://localhost:5000/audio/dummy.mp3" loop />

      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", padding: "20px" }}>
        <div style={{ fontSize: "13px", color: colors.muted, fontFamily: "'Kanit', sans-serif", letterSpacing: "2px", textTransform: "uppercase", marginBottom: "12px" }}>
          Based on your love of
        </div>
        <div style={{ fontSize: "32px", fontWeight: "700", color: colors.text, fontFamily: "'Kanit', sans-serif", textAlign: "center", letterSpacing: "-0.5px" }}>
          {artist?.name}
        </div>
        {artist?.genre && (
          <div style={{ fontSize: "14px", color: colors.muted, fontFamily: "'Kanit', sans-serif", marginTop: "6px" }}>
            {artist.genre}
          </div>
        )}
        <div style={{ fontSize: "14px", color: colors.teal, fontFamily: "'Kanit', sans-serif", marginTop: "12px" }}>
          we've put together something special for you.
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", paddingBottom: "16px", animation: "chevronPulse 1.5s ease-in-out infinite" }}>
        {[0, 1, 2].map(i => (
          <svg key={i} width="24" height="14" viewBox="0 0 24 14" fill="none" style={{ opacity: 1 - i * 0.25 }}>
            <path d="M2 12L12 2L22 12" stroke="#5DEBD7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ))}
        <span style={{ fontSize: "11px", color: colors.muted, fontFamily: "'Kanit', sans-serif", marginTop: "4px", letterSpacing: "0.5px" }}>swipe up</span>
      </div>
    </div>
  );
};

// ─── Slide 6: Pony Mode ───────────────────────────────────────────────────────
const PonyModeSlide = ({ artist, onPonyPress }) => {
  const [hovered, setHovered] = useState(false);
  const artistName = artist?.name || "your favorite artist";
  const ponyWordRef = useRef(null);
  const [arrowStyle, setArrowStyle] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!ponyWordRef.current || !containerRef.current) return;
      const ponyRect = ponyWordRef.current.getBoundingClientRect();
      const containerRect = containerRef.current.getBoundingClientRect();
      setArrowStyle({
        fromX: ponyRect.left - containerRect.left + ponyRect.width / 2,
        fromY: ponyRect.bottom - containerRect.top,
      });
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      ref={containerRef}
      style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", animation: "fadeSlideUp 0.5s ease forwards" }}
    >
      <div style={{ padding: "0 4px", display: "flex", flexDirection: "column", gap: "22px" }}>
        <p style={{ fontSize: "16px", fontWeight: "400", color: colors.text, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>
          First things first,{"\n"}
          Ponytail is about{" "}
          <em style={{ color: colors.teal, fontStyle: "italic" }}>you</em>
        </p>
        <p style={{ fontSize: "16px", fontWeight: "400", color: colors.text, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>
          {"     "}We saw you like{" "}
          <span style={{ color: colors.teal, fontWeight: "600" }}>{artistName}</span>
          {". So we generated a "}
          <span style={{ color: colors.teal, fontWeight: "600" }}>Radio Station</span>
          {" of what we think you might like based on this input. This is called "}
          <span style={{ color: colors.teal, fontWeight: "600" }}>Pony Mode</span>
          {". Just like any other platform, you type in what you like, and we'll do the rest."}
        </p>
        <p style={{ fontSize: "16px", fontWeight: "400", color: colors.text, fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>
          {"     "}Now...{" "}
          <strong>Click the </strong>
          <strong ref={ponyWordRef}>Pony</strong>
        </p>
      </div>

      <div style={{ position: "absolute", bottom: "0", left: "0", right: "0", height: "220px", pointerEvents: "none" }}>
        {arrowStyle && (
          <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }} viewBox="0 0 311 220">
            <defs>
              <marker id="arrowheadPony" markerWidth="10" markerHeight="7" refX="0" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#FF4444" />
              </marker>
            </defs>
            <path
              d={`M ${arrowStyle.fromX} -80 C ${arrowStyle.fromX + 40} 40, 280 80, 270 148`}
              stroke="#FF4444" strokeWidth="2" fill="none" markerEnd="url(#arrowheadPony)"
            />
          </svg>
        )}
        <div style={{ position: "absolute", bottom: "76px", right: "22px", display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", animation: "chevronPulse 1.5s ease-in-out infinite", pointerEvents: "none" }}>
          {[0, 1].map(i => (
            <svg key={i} width="20" height="12" viewBox="0 0 24 14" fill="none" style={{ opacity: 1 - i * 0.35 }}>
              <path d="M2 12L12 2L22 12" stroke="#5DEBD7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ))}
        </div>
        <div
          {...pressable(onPonyPress)}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          style={{
            position: "absolute", bottom: "10px", right: "20px",
            width: "52px", height: "52px", cursor: "pointer",
            transition: "all 0.2s ease",
            transform: hovered ? "scale(1.08)" : "scale(1)",
            filter: hovered ? "drop-shadow(0 0 12px rgba(93,235,215,0.7))" : "drop-shadow(0 0 6px rgba(93,235,215,0.4))",
            pointerEvents: "all", display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          <img src={require('../components/icons/PonyMode.svg')} alt="Pony Mode" style={{ width: "52px", height: "52px", objectFit: "contain" }} />
        </div>
      </div>
    </div>
  );
};

// ─── Slide 7: Goat Mode ───────────────────────────────────────────────────────
const GoatModeSlide = ({ onGoatPress }) => {
  const [hovered, setHovered] = useState(false);
  const touchStartY = useRef(null);
  const mouseStartY = useRef(null);

  const handleTouchStart = (e) => { touchStartY.current = e.touches[0].clientY; };
  const handleTouchEnd = (e) => {
    if (touchStartY.current === null) return;
    if (touchStartY.current - e.changedTouches[0].clientY > 50) onGoatPress();
    touchStartY.current = null;
  };
  const handleMouseDown = (e) => { mouseStartY.current = e.clientY; };
  const handleMouseUp = (e) => {
    if (mouseStartY.current === null) return;
    if (mouseStartY.current - e.clientY > 50) onGoatPress();
    mouseStartY.current = null;
  };

  const gold = "#f5cf00";

  return (
    <div
      style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", position: "relative", animation: "fadeSlideUp 0.5s ease forwards", userSelect: "none", overflowY: "auto", overflowX: "hidden" }}
      onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown} onMouseUp={handleMouseUp}
    >
      <div style={{ padding: "0 4px 160px", display: "flex", flexDirection: "column", gap: "0px" }}>
        <p style={{ fontSize: "16px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>Introducing...</p>
        <h2 style={{ fontSize: "26px", fontWeight: "700", color: "#5DEBD7", fontFamily: "'Kanit', sans-serif", letterSpacing: "2px", margin: 0, textAlign: "center" }}>GOAT MODE</h2>
        <div style={{ height: "16px" }} />
        <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0, paddingLeft: "16px" }}>
          ...Welcome to <span style={{ color: "#5DEBD7", fontWeight: "600" }}>Goat Mode™</span>, the first ever <strong>hackable algorithm</strong>.
        </p>
        <div style={{ height: "16px" }} />
        <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0, paddingLeft: "16px" }}>
          Think of it as a way to tweak the algorithm to better suit your vibe.
        </p>
        <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0, paddingLeft: "16px" }}>
          This feature is complex. It's not for the average listener;
        </p>
        <div style={{ height: "16px" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: "0px", textAlign: "center" }}>
          <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>It's for the <span style={{ color: "#5DEBD7", fontWeight: "600" }}>music lovers</span>.</p>
          <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>It's for the <span style={{ color: gold, fontWeight: "600" }}>indie artists</span>.</p>
          <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>It's for the people looking for <span style={{ color: "#5DEBD7", fontWeight: "600" }}>new shit</span>.</p>
          <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0 }}>But especially,<br />It's for <span style={{ color: gold, fontWeight: "600" }}>that guy</span> at the old record store.</p>
        </div>
        <div style={{ height: "16px" }} />
        <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0, textAlign: "center" }}>
          You know, the guy with the <span style={{ color: "#5DEBD7", fontWeight: "600" }}>ponytail</span>. Now you know.
        </p>
        <div style={{ height: "16px" }} />
        <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0, textAlign: "center" }}>
          And maybe <span style={{ color: "#5DEBD7", fontWeight: "600" }}>ponytail</span> is for you.
        </p>
        <p style={{ fontSize: "15px", fontWeight: "400", color: "#ffffff", fontFamily: "'Kanit', sans-serif", lineHeight: 1.6, margin: 0, textAlign: "left" }}>
          Click the arrow to discover<br />how to <span style={{ color: gold, fontWeight: "600" }}>do music better</span>
        </p>
      </div>

      <div style={{ position: "absolute", bottom: "0", left: "0", right: "0", height: "220px", pointerEvents: "none" }}>
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }} viewBox="0 0 311 220">
          <defs>
            <marker id="arrowheadGoat" markerWidth="10" markerHeight="7" refX="0" refY="3.5" orient="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="#FF4444" />
            </marker>
          </defs>
          <path d="M 171 190 C 210 160, 265 120, 265 144" stroke="#FF4444" strokeWidth="2" fill="none" markerEnd="url(#arrowheadGoat)" />
        </svg>

        <div
          {...pressable(onGoatPress, { label: "Continue" })}
          onMouseDown={e => e.stopPropagation()}
          onMouseUp={e => e.stopPropagation()}
          style={{ position: "absolute", bottom: "76px", right: "22px", display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", animation: "chevronPulse 1.5s ease-in-out infinite", cursor: "pointer", padding: "6px", pointerEvents: "all" }}
        >
          {[0, 1].map(i => (
            <svg key={i} width="20" height="12" viewBox="0 0 24 14" fill="none" style={{ opacity: 1 - i * 0.35 }}>
              <path d="M2 12L12 2L22 12" stroke="#5DEBD7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ))}
        </div>

        <div
          {...pressable(onGoatPress)}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onMouseDown={e => e.stopPropagation()}
          onMouseUp={e => e.stopPropagation()}
          style={{
            position: "absolute", bottom: "10px", right: "20px",
            width: "52px", height: "52px", cursor: "pointer",
            transition: "all 0.2s ease",
            transform: hovered ? "scale(1.08)" : "scale(1)",
            filter: hovered ? "drop-shadow(0 0 12px rgba(93,235,215,0.7))" : "drop-shadow(0 0 6px rgba(93,235,215,0.4))",
            pointerEvents: "all", display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          <img src={require('../components/icons/GoatMode.svg')} alt="Goat Mode" style={{ width: "52px", height: "52px", objectFit: "contain" }} />
        </div>
      </div>
    </div>
  );
};

// ─── Slide 8: Placeholder ─────────────────────────────────────────────────────
const PlaceholderSlide = ({ setAppScreen }) => (
  <div style={{ width: "100%", flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", animation: "fadeSlideUp 0.5s ease forwards" }}>
    <div style={{ fontSize: "18px", fontWeight: "600", color: colors.muted, fontFamily: "'Kanit', sans-serif", textAlign: "center", lineHeight: 1.5 }}>
      More onboarding content coming soon...
    </div>
    <div style={{ marginTop: "32px" }}>
      <NextButton onPress={() => setAppScreen("home")} label="Enter Ponytail" />
    </div>
  </div>
);

// ─── Root Onboarding Component ────────────────────────────────────────────────
export default function OnboardingScreen({ setScreen }) {
  const [step, setStep] = useState("birthday");   // date of birth first, before any email (COPPA)
  const [birthDate, setBirthDate] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [artists, setArtists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null);   // in-app sheet instead of alert()
  const [username, setUsername] = useState("");

  // ── Shared background — cover art from local DB ──
  const [coverUrl, setCoverUrl] = useState(null);
  const [bgLoaded, setBgLoaded] = useState(false);

  const handleFinishSignup = async (selectedArtists) => {
    setLoading(true);
    try {
      await register(email, username, password, false, null, null, birthDate);
      await updateProfile({ favorite_artists: selectedArtists });
      setArtists(selectedArtists);

      // ── Use cover art from first selected artist (from local DB) ──
      if (selectedArtists[0]?.coverUrl) {
        setCoverUrl(selectedArtists[0].coverUrl);
      }

      setStep("intro");
    } catch (err) {
      if (!err.response) {
        setNotice({ title: "Couldn't reach Ponytail", message: "Check your connection and try again." });
        return;
      }
      const data = err.response?.data || {};
      const isUsernameProblem = ['USERNAME_TAKEN', 'USERNAME_RESERVED', 'USERNAME_INVALID', 'USERNAME_ARTIST'].includes(data.code);
      setNotice({
        title: data.code === 'RATE_LIMITED' ? "Let's take a short break"
          : isUsernameProblem ? "Choose another username" : "We couldn't create your account",
        message: data.error || "Something went wrong. Please try again.",
        backToUsername: isUsernameProblem,
      });
    } finally {
      setLoading(false);
    }
  };

  // ── Gradient fallback ──
  const hue = artists[0] ? artists[0].name.charCodeAt(0) * 37 % 360 : 200;
  const gradientBg = `linear-gradient(160deg, hsl(${hue}, 40%, 20%) 0%, hsl(${hue + 40}, 30%, 12%) 100%)`;

  const isFullHeightSlide = ["intro", "artist", "ponymode", "goatmode", "placeholder"].includes(step);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Kanit', sans-serif; }
        body { background: #222222; }
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes chevronPulse {
          0%, 100% { transform: translateY(0); opacity: 1; }
          50% { transform: translateY(-6px); opacity: 0.6; }
        }
        input::placeholder { color: #555; }
        input:-webkit-autofill {
          -webkit-box-shadow: 0 0 0 30px #2c2c2c inset !important;
          -webkit-text-fill-color: white !important;
        }
      `}</style>

      <div style={{
        minHeight: "100vh", width: "100%", backgroundColor: colors.bg,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'Kanit', sans-serif", padding: "20px",
      }}>
        <div style={{
          width: "375px",
          minHeight: "750px",
          height: isFullHeightSlide ? "750px" : "auto",
          backgroundColor: colors.bg,
          borderRadius: "40px",
          boxShadow: "0 40px 120px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.05)",
          display: "flex", flexDirection: "column",
          padding: isFullHeightSlide ? "0" : "60px 32px 40px",
          position: "relative", overflow: "hidden",
        }}>

          {/* ── Persistent background across all full-height slides ── */}
          {isFullHeightSlide && (
            <div style={{ position: "absolute", inset: 0, zIndex: 0, background: gradientBg }}>
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt=""
                  onLoad={() => setBgLoaded(true)}
                  style={{
                    width: "100%", height: "100%", objectFit: "cover",
                    opacity: bgLoaded ? 0.35 : 0,
                    transition: "opacity 0.8s ease",
                  }}
                />
              )}
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(34,34,34,0.5) 0%, rgba(34,34,34,0.85) 100%)" }} />
            </div>
          )}

          {/* ── Form steps ── */}
          {step === "birthday" && (
            <BirthdayStep birthDate={birthDate} setBirthDate={setBirthDate} onNext={() => setStep("email")} NextButton={NextButton} colors={colors} />
          )}
          {step === "email" && <EmailStep email={email} setEmail={setEmail} onNext={() => setStep("password")} />}
          {step === "password" && <PasswordStep password={password} setPassword={setPassword} onNext={() => setStep("username")} loading={loading} />}
          {step === "username" && (
            <UsernameStep
              username={username}
              setUsername={setUsername}
              onNext={() => setStep("artists")}
              Input={PonytailInput}
              NextButton={NextButton}
              colors={colors}
            />
          )}
          {step === "artists" && <FavoriteArtistsStep onNext={handleFinishSignup} loading={loading} />}

          {/* ── Full height slides ── */}
          {step === "intro" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "60px 32px 0", position: "relative", zIndex: 1 }}>
              <IntroSlide onNext={() => setScreen("home")} onSwipeUp={() => setStep("artist")} />
            </div>
          )}

          {step === "artist" && (
            <>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", position: "relative", zIndex: 1 }}>
                <ArtistSlide artist={artists[0]} onSwipeUp={() => setStep("ponymode")} />
              </div>
              <div style={{ position: "relative", zIndex: 1 }}>
                <MiniPlayer track={{ title: "Your collection is loading...", artist: artists[0]?.name || "", album: artists[0]?.genre || "", coverUrl: artists[0]?.coverUrl || null }} />
                <FooterNav activeTab="home" onTabPress={() => {}} />
              </div>
            </>
          )}

          {step === "ponymode" && (
            <>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "60px 32px 0", overflow: "hidden", position: "relative", zIndex: 1 }}>
                <PonyModeSlide artist={artists[0]} onPonyPress={() => setStep("goatmode")} />
              </div>
              <div style={{ position: "relative", zIndex: 1 }}>
                <MiniPlayer track={{ title: "Your collection is loading...", artist: artists[0]?.name || "", album: artists[0]?.genre || "", coverUrl: artists[0]?.coverUrl || null }} />
                <FooterNav activeTab="home" onTabPress={() => {}} />
              </div>
            </>
          )}

          {step === "goatmode" && (
            <>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "60px 32px 0", overflow: "hidden", position: "relative", zIndex: 1 }}>
                <GoatModeSlide onGoatPress={() => setStep("placeholder")} />
              </div>
              <div style={{ position: "relative", zIndex: 1 }}>
                <MiniPlayer track={{ title: "Your collection is loading...", artist: artists[0]?.name || "", album: artists[0]?.genre || "", coverUrl: artists[0]?.coverUrl || null }} />
                <FooterNav activeTab="home" onTabPress={() => {}} />
              </div>
            </>
          )}

          {step === "placeholder" && (
            <>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "60px 32px 20px", position: "relative", zIndex: 1 }}>
                <PlaceholderSlide setAppScreen={setScreen} />
              </div>
              <div style={{ position: "relative", zIndex: 1 }}>
                <MiniPlayer track={{ title: "Your collection is loading...", artist: artists[0]?.name || "", album: artists[0]?.genre || "", coverUrl: artists[0]?.coverUrl || null }} />
                <FooterNav activeTab="home" onTabPress={() => {}} />
              </div>
            </>
          )}

          <PonytailNotice
            isOpen={!!notice}
            onClose={() => { if (notice?.backToUsername) setStep("username"); setNotice(null); }}
            title={notice?.title}
            message={notice?.message}
          />
        </div>
      </div>
    </>
  );
}