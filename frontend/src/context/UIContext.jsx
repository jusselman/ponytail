import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { getMyPlaylists } from "../services/playlistService";
import { getUnreadCount } from "../services/messageService";
import { getMyUploads, logout, accountIdOf } from "../services/authService";
import { usePlayer } from "./PlayerContext";
import { clearRadioSession } from "./radioSession";

const UIContext = createContext(null);

// `setScreen` is App.js's top-level screen-switcher, handed down here so any
// component below the provider (e.g. SettingsPanel's logout confirm) can
// navigate — like back to "login" — without prop-drilling it through every
// screen's <ProfilePanel />/<SettingsPanel /> call site.
// Screens where someone is signed in and using the app (not login or signup)
const SIGNED_IN_SCREENS = ["home", "search", "mymusic", "radio", "bulletin"];

export function UIProvider({ children, setScreen, screen }) {
  const { resetPlayer } = usePlayer();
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
  const endSession = useCallback(async ({ forgetLogin = true, notice = null } = {}) => {
    resetPlayer();
    if (forgetLogin) await logout();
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
      const tokenChanged = e.key === "ponytail_token" || e.key === null; // null: storage cleared
      if (!tokenChanged) return;
      // Same account signing in again elsewhere just refreshes the login: fine
      if (accountIdOf(e.oldValue) === accountIdOf(e.newValue)) return;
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