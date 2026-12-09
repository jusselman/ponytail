// ─── Accessibility helpers ────────────────────────────────────────────────────
// pressable(onPress, { label }) turns any element (a styled <div> or <span>)
// into a proper button for keyboard and screen-reader users without changing
// how it looks: it gets role="button", can be reached with Tab, and Enter or
// Space activates it, just like a click. Spread it onto the element in place of
// onClick:
//
//   <div {...pressable(() => onPlay(track), { label: `Play ${track.title}` })} style={...}>
//
// label is only needed when the element shows no text (an icon or a cover).
// When onPress is missing (e.g. `disabled ? undefined : fn`) nothing is added,
// so a disabled control behaves exactly as before.
export const pressable = (onPress, { label } = {}) => {
  if (!onPress) return {};
  return {
    role: "button",
    tabIndex: 0,
    ...(label ? { "aria-label": label } : {}),
    onClick: onPress,
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget) return; // keys meant for something inside
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onPress(e);
      }
    },
  };
};

// seekable(...) for progress bars you can click to jump to a point in the track.
// Adds slider semantics so keyboard users can seek with the arrow keys
// (5 seconds per press, Home and End for start and end) and screen readers
// announce the position.
export const seekable = ({ onClick, current, duration, onSeekTo, label = "Seek" }) => {
  const now = Math.max(0, Math.floor(current || 0));
  const total = Math.max(0, Math.floor(duration || 0));
  const fmt = (s) => `${Math.floor(s / 60)} minutes ${s % 60} seconds`;
  return {
    role: "slider",
    tabIndex: 0,
    "aria-label": label,
    "aria-valuemin": 0,
    "aria-valuemax": total,
    "aria-valuenow": now,
    "aria-valuetext": total ? `${fmt(now)} of ${fmt(total)}` : fmt(now),
    onClick,
    onKeyDown: (e) => {
      if (!onSeekTo || !total) return;
      const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
      if (step !== undefined) { e.preventDefault(); onSeekTo(Math.min(total, Math.max(0, now + step))); }
      else if (e.key === "Home") { e.preventDefault(); onSeekTo(0); }
      else if (e.key === "End") { e.preventDefault(); onSeekTo(Math.max(0, total - 1)); }
    },
  };
};
