import { useEffect, useRef } from "react";

// ─── useDialog ────────────────────────────────────────────────────────────────
// Makes a slide-up sheet or slide-in panel behave like a real dialog for
// keyboard and screen-reader users. Spread what it returns onto the panel's
// outer element:
//
//   const dialog = useDialog({ isOpen, onClose, label: "Settings" });
//   <div {...dialog} style={...}>...</div>
//
// While open:  focus moves into the panel, Tab stays inside it, Escape closes
//              it, and screen readers announce it as a dialog called `label`.
// When closed: the panel is `inert`, so its buttons can't be tabbed to while
//              it sits off-screen, and focus goes back to whatever opened it.
// Panels can stack (a sheet over a panel): only the top one reacts to keys.

const stack = [];

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), ' +
  'select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function useDialog({ isOpen, onClose, label }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    el.inert = !isOpen;
    if (!isOpen) return undefined;

    const opener = document.activeElement;
    const entry = { el };
    stack.push(entry);

    // After the slide-in starts, put focus on the first control (or the panel)
    const timer = setTimeout(() => {
      if (el.contains(document.activeElement)) return;
      const first = el.querySelector(FOCUSABLE);
      if (first) first.focus({ preventScroll: true });
      else { el.setAttribute("tabindex", "-1"); el.focus({ preventScroll: true }); }
    }, 60);

    const onKeyDown = (e) => {
      if (stack[stack.length - 1] !== entry) return;   // a sheet above us handles it
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (items.length === 0) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      const i = stack.indexOf(entry);
      if (i !== -1) stack.splice(i, 1);
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  return { ref, role: "dialog", "aria-modal": isOpen ? "true" : undefined, "aria-label": label };
}
