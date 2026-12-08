// ─── App-wide accessibility basics ────────────────────────────────────────────
// Mounted once in App.js. Covers what every screen needs, so individual
// components don't each have to remember it:
//   - a visible focus ring for keyboard users. Many components set
//     outline: "none" inline; :focus-visible with !important wins over that, and
//     only shows for keyboard focus, never for mouse or touch;
//   - reduced motion: people who ask their device for less motion get no
//     slide-ups, fades or pulsing (WCAG 2.3.3);
//   - .sr-only, text that only screen readers announce;
//   - the "Skip to content" link, shown when it receives keyboard focus, which
//     jumps past the header to the element with id="main-content" on the
//     screen (Home, Search, My Music, Radio, Bulletin each mark one).

const CSS = `
  *:focus-visible {
    outline: 2px solid #5DEBD7 !important;
    outline-offset: 2px !important;
    border-radius: 4px;
  }
  #main-content:focus, #main-content:focus-visible { outline: none !important; }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-delay: 0s !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      transition-delay: 0s !important;
      scroll-behavior: auto !important;
    }
  }

  .sr-only {
    position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }

  .skip-link {
    position: absolute; left: 12px; top: -60px; z-index: 5000;
    padding: 10px 16px; border-radius: 10px;
    background: #5DEBD7; color: #1a1a1a; font: 600 14px 'Kanit', sans-serif;
    text-decoration: none; transition: top 0.15s ease;
  }
  .skip-link:focus { top: 12px; }
`;

export const A11yGlobalStyles = () => <style>{CSS}</style>;

export const SkipLink = () => (
  <a
    href="#main-content"
    className="skip-link"
    onClick={(e) => {
      const target = document.getElementById("main-content");
      if (!target) return;
      e.preventDefault();
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus();
      target.scrollIntoView({ block: "start" });
    }}
  >
    Skip to content
  </a>
);
