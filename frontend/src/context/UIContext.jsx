import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import axios from "axios";
import { getMyPlaylists } from "../services/playlistService";
import { getUnreadCount } from "../services/messageService";
import { getMyUploads, logout, dropLogin, onSessionLost, refreshSession, getToken, ACCOUNT_MARKER_KEY } from "../services/authService";
import { usePlayer } from "./PlayerContext";
import { clearRadioSession } from "./radioSession";
import { IDLE_SIGN_OUT_MINUTES } from "../constants/session";

const UIContext = createContext(null);

// `setScreen` is App.js's top-level screen-switcher, handed down here so any
// component below the provider (e.g. SettingsPanel's logout confirm) can
// navigate — like back to "login" — without prop-drilling it through every
// screen's <ProfilePanel />/<SettingsPanel /> call site.
// Screens where someone is signed in and using the app (not login or signup)
const SIGNED_IN_SCREENS = ["home", "search", "mymusic", "radio", "bulletin"];

export function UIProvider({ children, setScreen, screen }) {
  const { resetPlayer, isPlaying } = usePlayer();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [profileImage, setProfileImage] = useState(null);
  const [user, setUser] = useState(null);

  // ── The logged-in user's own playlists — kept here (not locally in each
  // screen) so MyMusicScreen and ProfilePanel share one source of truth. Before
  // this, each screen fetched and stored its own copy on mount, so creating a
  // playlist in one place only updated that screen; the other stayed stale
  // until the whole app remounted. addMyPlaylist gives instant optimistic
  // updates on create; refreshMyPlaylists re-syncs (e.g. after editing tracks). ──
  const [myPlaylists, setMyPlaylists] = useState([]);
  const refreshMyPlaylists = useCallback(async () => {
    try {
      const data = await getMyPlaylists();
      setMyPlaylists(data || []);
    } catch (err) {
      console.log('Failed to fetch playlists:', err);
    }
  }, []);
  const addMyPlaylist = useCallback((playlist) => {
    setMyPlaylists(prev => [playlist, ...prev]);
  }, []);

  // ── A musician's own uploaded tracks — shared the same way as myPlaylists, so
  // edits made from Settings > Library > My Music show up in the My Music tab's
  // Your Uploads row (and vice versa) without a remount. ──
  const [myUploads, setMyUploads] = useState([]);
  const refreshMyUploads = useCallback(async () => {
    try {
      const data = await getMyUploads();
      setMyUploads(data || []);
    } catch (err) {
      console.log('Failed to fetch uploads:', err);
    }
  }, []);
  const updateMyUploadLocal = useCallback((updated) => {
    setMyUploads(prev => prev.map(t => (t.id === updated.id ? { ...t, ...updated } : t)));
  }, []);
  const removeMyUploadLocal = useCallback((deleted) => {
    setMyUploads(prev => prev.filter(t => t.id !== deleted.id));
  }, []);

  // ── Viewing another user's public profile — separate from the above, which is
  // always the logged-in user's own profile ──
  const [isUserProfileOpen, setIsUserProfileOpen] = useState(false);
  const [viewedUsername, setViewedUsername] = useState(null);

  // ── Viewing a playlist read-only (someone else's public playlist, or one you follow) ──
  const [isPublicPlaylistOpen, setIsPublicPlaylistOpen] = useState(false);
  const [viewedPlaylistId, setViewedPlaylistId] = useState(null);

  const openProfile = useCallback(() => setIsProfileOpen(true), []);
  const closeProfile = useCallback(() => setIsProfileOpen(false), []);
  const openSettings = useCallback(() => setIsSettingsOpen(true), []);
  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

  const openUserProfile = useCallback((username) => {
    setViewedUsername(username);
    setIsUserProfileOpen(true);
  }, []);
  const closeUserProfile = useCallback(() => {
    setIsUserProfileOpen(false);
    setViewedUsername(null);
  }, []);

  const openPublicPlaylist = useCallback((playlistId) => {
    setViewedPlaylistId(playlistId);
    setIsPublicPlaylistOpen(true);
  }, []);
  const closePublicPlaylist = useCallback(() => {
    setIsPublicPlaylistOpen(false);
    setViewedPlaylistId(null);
  }, []);

  // ── Tipping. tipTarget is what prompted the tip (a track, playlist or post,
  // see components/TipPanel.jsx); TipPanel slides up while it is set. ──
  const [tipTarget, setTipTarget] = useState(null);
  const openTip = useCallback((target) => setTipTarget(target), []);
  const closeTip = useCallback(() => setTipTarget(null), []);

  // ── Reporting. reportTarget is what's being reported (see
  // components/ReportSheet.jsx); ReportSheet slides up while it is set. ──
  const [reportTarget, setReportTarget] = useState(null);
  const openReport = useCallback((target) => setReportTarget(target), []);
  const closeReport = useCallback(() => setReportTarget(null), []);

  // ── Direct messages. The inbox (list of threads) and an open conversation are
  // separate panels so a thread opened from someone's profile doesn't need the
  // inbox underneath it. `activeConversation` is { id, otherUser }. ──
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [activeConversation, setActiveConversation] = useState(null);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);

  const openInbox = useCallback(() => setIsInboxOpen(true), []);
  const closeInbox = useCallback(() => setIsInboxOpen(false), []);
  const openConversation = useCallback((conversation) => setActiveConversation(conversation), []);
  const closeConversation = useCallback(() => setActiveConversation(null), []);

  const refreshUnreadCount = useCallback(async () => {
    try {
      setUnreadMessageCount(await getUnreadCount());
    } catch (err) {
      // Not logged in yet, or backend down — the badge just stays as-is.
    }
  }, []);

  // ── Poll the unread badge while someone is logged in. 15s is plenty for a
  // badge; the open thread polls much faster on its own. ──
  useEffect(() => {
    if (!user?.id) {
      setUnreadMessageCount(0);
      return;
    }
    refreshUnreadCount();
    const interval = setInterval(refreshUnreadCount, 15000);
    return () => clearInterval(interval);
  }, [user?.id, refreshUnreadCount]);

  // ── Back to a signed-out app: every value that belongs to one account goes
  // back to how it starts, so the next person who signs in on this device
  // never sees the previous account's data (SECURITY_RISKS.md SR-46) ──
  const resetSession = useCallback(() => {
    setIsProfileOpen(false);
    setIsSettingsOpen(false);
    setProfileImage(null);
    setUser(null);
    setMyPlaylists([]);
    setMyUploads([]);
    setIsUserProfileOpen(false);
    setViewedUsername(null);
    setIsPublicPlaylistOpen(false);
    setViewedPlaylistId(null);
    setTipTarget(null);
    setReportTarget(null);
    setIsInboxOpen(false);
    setActiveConversation(null);
    setUnreadMessageCount(0);
  }, []);

  // ── End the session: stop and empty the player, forget the Radio dial, reset
  // every per-account value, and go back to the login screen
  // (SECURITY_RISKS.md SR-44 to SR-46). `forgetLogin` also removes the stored
  // login (normal logout); a tab that was signed out by another tab leaves it,
  // because it now belongs to the other tab's account (SR-51). ──
  const [signedOutNotice, setSignedOutNotice] = useState(null);
  const endSession = useCallback(async ({ forgetLogin = true, notice = null, revoke = true } = {}) => {
    resetPlayer();
    if (forgetLogin) await logout({ revoke });
    else dropLogin();   // the stored login belongs to another tab now (SR-51)
    clearRadioSession();
    resetSession();
    setSignedOutNotice(notice);
    setScreen("login");
  }, [resetPlayer, resetSession, setScreen]);

  // ── One login per browser: every tab shares the stored login, so when
  // another tab signs in to a different account or signs out, this tab would
  // otherwise keep showing its old account while acting as the new one.
  // Browsers tell other tabs when stored values change; end this tab's session
  // and explain why (SECURITY_RISKS.md SR-51). Web only. ──
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    if (typeof window === "undefined" || !window.addEventListener) return;
    const onStorage = (e) => {
      // The stored marker says which account this browser is signed in to; the
      // login itself is in each tab's memory (SR-11)
      const accountChanged = e.key === ACCOUNT_MARKER_KEY || e.key === null; // null: storage cleared
      if (!accountChanged) return;
      // Same account signing in again elsewhere: fine
      if ((e.oldValue || null) === (e.newValue || null)) return;
      if (!SIGNED_IN_SCREENS.includes(screenRef.current)) return;
      endSession({
        forgetLogin: false,
        notice: e.newValue
          ? {
              title: "You were signed out here",
              message: "Ponytail was signed in to a different account in another tab, and a browser can only use one account at a time. To use two accounts side by side, open the second one in a private window or another browser.",
            }
          : {
              title: "You signed out in another tab",
              message: "Sign in again to keep listening.",
            },
      });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [endSession]);

  // ── When the server refuses this login (expired, cancelled by signing out or
  // changing the password elsewhere, account deleted or suspended), go back to
  // the login screen and say why, instead of leaving screens empty or broken
  // (SECURITY_RISKS.md SR-48). Only the codes the server's sign-in check sends
  // count: a wrong password in a form is a 400 and is left to that form.
  // Covers both axios (the services) and fetch (a few screens). ──
  const endingRef = useRef(false);
  useEffect(() => {
    const API_PREFIX = "http://localhost:5000/api/";
    const ENDED = {
      SESSION_ENDED: { title: "You've been signed out", message: "Your session ended, or you signed out on another device. Sign in again to keep listening." },
      NO_ACCOUNT: { title: "You've been signed out", message: "This account no longer exists." },
      SUSPENDED: { title: "Account suspended", message: "This account has been suspended. If you think this is a mistake, email support@ponytail.app." },
      ACCOUNT_SWITCHED: { title: "You were signed out here", message: "Ponytail was signed in to a different account in another tab, and a browser can only use one account at a time. To use two accounts side by side, open the second one in a private window or another browser." },
    };
    const handle = (url, status, code, hadLogin) => {
      if (!hadLogin || !String(url || "").startsWith(API_PREFIX)) return;
      if (String(url).includes("/auth/logout")) return;   // signing out anyway
      // A 15-minute login ran out mid-request: renew it. If the session itself
      // has ended, refreshSession reports that through onSessionLost below.
      if (status === 401 && code === "TOKEN_EXPIRED") { refreshSession(); return; }
      if (!(status === 401 || status === 403) || !ENDED[code]) return;
      if (endingRef.current || !SIGNED_IN_SCREENS.includes(screenRef.current)) return;
      endingRef.current = true;
      // The server already refused the login, so there's nothing to cancel there
      endSession({ notice: ENDED[code], revoke: false }).finally(() => { endingRef.current = false; });
    };
    const hasAuth = (headers) => {
      if (!headers) return false;
      if (typeof headers.get === "function") return Boolean(headers.get("Authorization"));
      return Boolean(headers.Authorization || headers.authorization);
    };

    const interceptor = axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const r = error?.response;
        const cfg = error?.config;
        // The login ran out (a laptop waking from sleep, say): renew it and
        // send the same request again, once, so nothing visibly fails
        if (r?.status === 401 && r.data?.code === "TOKEN_EXPIRED" && cfg && !cfg._ponytailRetried && hasAuth(cfg.headers)) {
          cfg._ponytailRetried = true;
          if (await refreshSession()) {
            const fresh = `Bearer ${await getToken()}`;
            if (typeof cfg.headers?.set === "function") cfg.headers.set("Authorization", fresh);
            else cfg.headers = { ...cfg.headers, Authorization: fresh };
            return axios(cfg);
          }
          return Promise.reject(error);
        }
        if (r) handle(cfg?.url, r.status, r.data?.code, hasAuth(cfg?.headers));
        return Promise.reject(error);
      }
    );

    let restoreFetch = null;
    if (typeof window !== "undefined" && typeof window.fetch === "function") {
      const originalFetch = window.fetch;
      window.fetch = async (input, init) => {
        const res = await originalFetch(input, init);
        if (res.status === 401 || res.status === 403) {
          const url = typeof input === "string" ? input : input?.url;
          const hadLogin = hasAuth(init?.headers) || hasAuth(input?.headers);
          res.clone().json().then((body) => handle(url, res.status, body?.code, hadLogin)).catch(() => {});
        }
        return res;
      };
      restoreFetch = () => { window.fetch = originalFetch; };
    }

    // The session couldn't be renewed: ended, suspended, or another account
    // signed in in another tab. Another tab's login must be left alone.
    const unsubscribe = onSessionLost((code) => {
      if (endingRef.current || !SIGNED_IN_SCREENS.includes(screenRef.current)) return;
      endingRef.current = true;
      const notice = ENDED[code] || ENDED.SESSION_ENDED;
      endSession({ notice, revoke: false, forgetLogin: code !== "ACCOUNT_SWITCHED" })
        .finally(() => { endingRef.current = false; });
    });

    return () => {
      axios.interceptors.response.eject(interceptor);
      if (restoreFetch) restoreFetch();
      unsubscribe();
    };
  }, [endSession]);

  // ── Sign out after a long time with nobody there (SR-53). Any tap, click,
  // key, scroll or music playing counts as someone being there. ──
  const lastActivityRef = useRef(Date.now());
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  useEffect(() => {
    if (!IDLE_SIGN_OUT_MINUTES || typeof window === "undefined" || !window.addEventListener) return;
    const limitMs = IDLE_SIGN_OUT_MINUTES * 60 * 1000;
    const touch = () => { lastActivityRef.current = Date.now(); };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    const timer = setInterval(() => {
      if (isPlayingRef.current) { touch(); return; }
      if (!SIGNED_IN_SCREENS.includes(screenRef.current)) { touch(); return; }
      if (Date.now() - lastActivityRef.current < limitMs || endingRef.current) return;
      endingRef.current = true;
      endSession({
        notice: {
          title: "Signed out to keep your account safe",
          message: `Ponytail signs out after ${IDLE_SIGN_OUT_MINUTES} minutes with nobody using it, in case this is a shared computer. Sign in again to keep listening.`,
        },
      }).finally(() => { endingRef.current = false; touch(); });
    }, 30 * 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      clearInterval(timer);
    };
  }, [endSession]);

  return (
    <UIContext.Provider value={{
      isProfileOpen, openProfile, closeProfile,
      isSettingsOpen, openSettings, closeSettings,
      profileImage, setProfileImage,
      user, setUser,
      isUserProfileOpen, viewedUsername, openUserProfile, closeUserProfile,
      isPublicPlaylistOpen, viewedPlaylistId, openPublicPlaylist, closePublicPlaylist,
      myPlaylists, refreshMyPlaylists, addMyPlaylist,
      myUploads, refreshMyUploads, updateMyUploadLocal, removeMyUploadLocal,
      isInboxOpen, openInbox, closeInbox,
      activeConversation, openConversation, closeConversation,
      unreadMessageCount, refreshUnreadCount,
      tipTarget, openTip, closeTip,
      reportTarget, openReport, closeReport,
      resetSession,
      endSession, signedOutNotice, clearSignedOutNotice: () => setSignedOutNotice(null),
      setScreen,
    }}>
      {children}
    </UIContext.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used within a UIProvider");
  return ctx;
}