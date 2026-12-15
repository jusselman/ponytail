import { useState, useEffect } from 'react';
import { useUI } from '../context/UIContext';
import { deleteAccount, downloadMyData } from '../services/authService';
import EditProfilePanel from './EditProfilePanel';
import ChangePasswordPanel from './ChangePasswordPanel';
import HelpCenterPanel from './HelpCenterPanel';
import LogoutConfirmModal from './LogoutConfirmModal';
import DeleteAccountModal from './DeleteAccountModal';
import AboutPonytailModal from './AboutPonytailModal';
import ReportProblemModal from './ReportProblemModal';
import ReportReceivedModal from './ReportReceivedModal';
import MyMusicLibraryPanel from './MyMusicLibraryPanel';
import MyPlaylistsLibraryPanel from './MyPlaylistsLibraryPanel';
import SongPanel from './SongPanel';
import PlaylistPanel from './PlaylistPanel';
import UploadTrackPanel from './UploadTrackPanel';
import BlockedUsersPanel from './BlockedUsersPanel';
import { getBlockedUsers } from '../services/blockService';
import { pressable } from '../utils/a11y';
import useDialog from '../utils/useDialog';

const colors = {
  bg: "#222222",
  bgCard: "#2a2a2a",
  bgCardHover: "#303030",
  teal: "#5DEBD7",
  tealGlow: "rgba(93,235,215,0.15)",
  text: "#ffffff",
  textSecondary: "#aaaaaa",
  muted: "#999999",
  border: "rgba(255,255,255,0.07)",
};

// ─── Icons ────────────────────────────────────────────────────────────────────
const ChevronLeft = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M15 18l-6-6 6-6" stroke={colors.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ChevronRight = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <path d="M9 18l6-6-6-6" stroke={colors.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ─── Toggle switch — teal track when on, matching the app's accent color used
// for every other "active" state (selected genre chips, focused inputs, etc). ──
const Toggle = ({ on, onToggle }) => (
  <div
    onClick={(e) => { e.stopPropagation(); onToggle(); }}
    aria-hidden="true"
    style={{
      width: "44px", height: "26px", borderRadius: "13px",
      backgroundColor: on ? colors.teal : "rgba(255,255,255,0.15)",
      position: "relative", cursor: "pointer", flexShrink: 0,
      transition: "background-color 0.2s ease",
    }}
  >
    <div style={{
      position: "absolute", top: "3px", left: on ? "21px" : "3px",
      width: "20px", height: "20px", borderRadius: "50%",
      backgroundColor: "#ffffff",
      transition: "left 0.2s ease",
      boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
    }} />
  </div>
);

// ─── Settings sections ────────────────────────────────────────────────────────
const SETTINGS = [
  {
    section: "Account",
    items: [
      { label: "Edit Profile", icon: "user" },
      { label: "Change Password", icon: "lock" },
    ],
  },
  {
    section: "Library",
    // ── My Music is musician-only (artistOnly); every account gets My Playlists.
    // Both open a manage list that slides in over this one. ──
    items: [
      { label: "My Music", icon: "music", artistOnly: true },
      { label: "My Playlists", icon: "playlist" },
    ],
  },
  {
    section: "Privacy",
    items: [
      { label: "Blocked Users", icon: "block" },
      // A copy of everything Ponytail holds about you (Privacy Policy section 7)
      { label: "Download My Data", icon: "download" },
    ],
  },
  {
    section: "Notifications",
    // ── Toggle-only section — no chevron, no modal, tapping the switch (or
    // the row) just flips that notification on/off in place. ──
    toggleOnly: true,
    items: [
      { label: "New Releases", icon: "bell" },
      { label: "Concert Alerts", icon: "pin" },
      { label: "Messages", icon: "message" },
    ],
  },
  {
    section: "Support",
    items: [
      { label: "Help Center", icon: "help" },
      { label: "Report a Problem", icon: "flag" },
      { label: "About Ponytail", icon: "info" },
    ],
  },
  {
    section: "Account Actions",
    items: [
      { label: "Log Out", icon: "logout", danger: true },
      { label: "Delete Account", icon: "trash", danger: true },
    ],
  },
];

// ─── Setting Icon ─────────────────────────────────────────────────────────────
const SettingIcon = ({ type, danger }) => {
  const stroke = danger ? "#ff6b6b" : colors.muted;
  const icons = {
    user: <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />,
    download: <><path d="M12 3v12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /><path d="M7 10l5 5 5-5" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 19h16" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    lock: <><rect x="3" y="11" width="18" height="11" rx="2" stroke={stroke} strokeWidth="1.8" /><path d="M7 11V7a5 5 0 0 1 10 0v4" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    bell: <><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    pin: <><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" stroke={stroke} strokeWidth="1.8" /><circle cx="12" cy="9" r="2.5" stroke={stroke} strokeWidth="1.8" /></>,
    music: <><path d="M9 18V5l12-2v13" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="6" cy="18" r="3" stroke={stroke} strokeWidth="1.8" /><circle cx="18" cy="16" r="3" stroke={stroke} strokeWidth="1.8" /></>,
    playlist: <><path d="M3 6h13M3 12h13M3 18h8" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /><path d="M17 18V10l4-1" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="15.5" cy="18" r="2" stroke={stroke} strokeWidth="1.8" /></>,
    block: <><circle cx="12" cy="12" r="9" stroke={stroke} strokeWidth="1.8" /><path d="M5.6 5.6l12.8 12.8" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    message: <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></>,
    help: <><circle cx="12" cy="12" r="10" stroke={stroke} strokeWidth="1.8" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    flag: <><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><line x1="4" y1="22" x2="4" y2="15" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    info: <><circle cx="12" cy="12" r="10" stroke={stroke} strokeWidth="1.8" /><line x1="12" y1="8" x2="12" y2="12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /><line x1="12" y1="16" x2="12.01" y2="16" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></>,
    trash: <><polyline points="3 6 5 6 21 6" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" /></>,
  };

  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      {icons[type]}
    </svg>
  );
};

// ─── Settings Panel ───────────────────────────────────────────────────────────
export default function SettingsPanel() {
  const {
    isSettingsOpen, closeSettings,
    closeProfile, setUser, setProfileImage, setScreen, endSession: endSessionShared,
    user,
    myUploads, refreshMyUploads, updateMyUploadLocal, removeMyUploadLocal,
    myPlaylists, refreshMyPlaylists, addMyPlaylist,
  } = useUI();
  const isArtist = !!user?.is_artist;

  // ── Library: which list is open, plus the full-width editors those lists
  // hand off to (SongPanel for an upload, PlaylistPanel for a playlist,
  // UploadTrackPanel for a new upload). The editors are rendered as siblings
  // of the 88%-wide drawer, like the confirmation modals below, so they cover
  // the whole screen card the same way they do from My Music. ──
  const [isMyMusicOpen, setIsMyMusicOpen] = useState(false);
  const [isMyPlaylistsOpen, setIsMyPlaylistsOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isPlaylistEditorOpen, setIsPlaylistEditorOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState(null);

  // ── Privacy > Blocked Users ──
  const [isBlockedOpen, setIsBlockedOpen] = useState(false);
  const [blockedCount, setBlockedCount] = useState(0);

  // ── Keep the Library row counts current each time Settings opens ──
  useEffect(() => {
    if (!isSettingsOpen) return;
    refreshMyPlaylists();
    if (isArtist) refreshMyUploads();
    getBlockedUsers().then(list => setBlockedCount(list.length)).catch(() => {});
  }, [isSettingsOpen, isArtist, refreshMyPlaylists, refreshMyUploads]);

  // ── Close any open Library list along with Settings, so reopening starts on
  // the main list ──
  useEffect(() => {
    if (isSettingsOpen) return;
    setIsMyMusicOpen(false);
    setIsMyPlaylistsOpen(false);
    setIsBlockedOpen(false);
  }, [isSettingsOpen]);

  const libraryValue = (label) => {
    if (label === "My Music") return `${myUploads.length} track${myUploads.length === 1 ? "" : "s"}`;
    if (label === "My Playlists") return `${myPlaylists.length}`;
    if (label === "Blocked Users") return blockedCount ? `${blockedCount}` : null;
    if (label === "Download My Data") return exportStatus;
    return null;
  };

  const visibleSettings = SETTINGS.map(group => ({
    ...group,
    items: group.items.filter(item => !item.artistOnly || isArtist),
  }));
  // ── Notifications are toggle-only, no modal — defaults match the old static
  // "On" value every item used to show. ──
  const [notifications, setNotifications] = useState({
    "New Releases": true,
    "Concert Alerts": true,
    "Messages": true,
  });
  const toggleNotification = (label) => {
    setNotifications(prev => ({ ...prev, [label]: !prev[label] }));
  };

  // ── Only "Edit Profile", "Change Password", "Log Out", "Delete Account",
  // "About Ponytail", "Help Center", and "Report a Problem" are wired up so
  // far — everything else in SETTINGS is still a static placeholder row. ──
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isHelpCenterOpen, setIsHelpCenterOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  // ── Report a Problem sends to the reports queue (see ReportProblemModal),
  // then hands off to the "received" confirmation below. ──
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isReportReceivedOpen, setIsReportReceivedOpen] = useState(false);
  // ── Change Password also asks "are you sure?" first, same as logout/delete,
  // before it ever shows the actual form. ──
  const [isChangePasswordConfirmOpen, setIsChangePasswordConfirmOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  // ── Delete Account is two steps on purpose, given how serious/irreversible
  // it is: a plain "are you sure?" first, and only on "Yes" does the real,
  // can't-be-undone confirmation (with the anxious pony) appear. ──
  const [isDeleteStep1Open, setIsDeleteStep1Open] = useState(false);
  const [isDeleteStep2Open, setIsDeleteStep2Open] = useState(false);

  // ── Download My Data: shows its progress in the row itself ──
  const [exportStatus, setExportStatus] = useState(null);
  const handleDownloadData = async () => {
    if (exportStatus === "Preparing…") return;
    setExportStatus("Preparing…");
    try {
      await downloadMyData();
      setExportStatus("Downloaded");
    } catch (err) {
      setExportStatus(err.response?.status === 429 ? "Try again later" : "Couldn't download");
    }
  };

  // ── Shared cleanup for both logging out and finishing an account deletion:
  // clears the stored auth token, resets the shared UIContext user/avatar/
  // panel-open state (so the next login doesn't briefly flash the previous
  // account's data or an already-open settings panel), then hands navigation
  // back to App.js's top-level screen switcher to land on the login screen —
  // completing the session either way. ──
  //
  // Also stops and empties the player, clears every per-account value in the
  // app and the Radio dial, and removes this account's data stored on the
  // device, so a shared laptop (a demo) never shows the next person the
  // previous person's music, playlists or card (SECURITY_RISKS.md SR-44 to SR-46). ──
  // Shared with the other-tab check in UIContext.jsx
  const endSession = () => endSessionShared();


  const handleConfirmLogout = async () => {
    setIsLogoutConfirmOpen(false);
    await endSession();
  };

  // ── The actual delete call — left to throw on failure so DeleteAccountModal's
  // own try/catch can show the error and let the user retry, rather than
  // silently closing on a failed request. ──
  const handleConfirmDeleteAccount = async (password) => {
    await deleteAccount(password);
    setIsDeleteStep2Open(false);
    // The account is gone, so there's no login left to cancel on the server
    await endSession({ revoke: false });
  };

  const dialog = useDialog({ isOpen: isSettingsOpen, onClose: closeSettings, label: "Settings" });
  return (
    <div style={{
      position: "absolute",
      inset: 0,
      zIndex: 1100,
      pointerEvents: isSettingsOpen ? "all" : "none",
    }}>
      {/* Backdrop */}
      {isSettingsOpen && (
        <div
          onClick={closeSettings}
          style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", zIndex: 0 }}
        />
      )}

      {/* Panel — slides in from right */}
      <div {...dialog} style={{
        position: "absolute",
        top: 0, right: 0, bottom: 0,
        width: "88%",
        backgroundColor: colors.bg,
        zIndex: 1,
        transform: isSettingsOpen ? "translateX(0)" : "translateX(100%)",
        transition: "transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}>

        {/* Header */}
        <div style={{
          padding: "48px 20px 16px",
          borderBottom: `1px solid ${colors.border}`,
          display: "flex", alignItems: "center", gap: "12px",
          flexShrink: 0,
        }}>
          <button aria-label="Back"
            onClick={closeSettings}
            style={{ background: "none", border: "none", cursor: "pointer", padding: "4px", display: "flex" }}
          >
            <ChevronLeft />
          </button>
          <div style={{ fontSize: "18px", fontWeight: "700", color: colors.text, fontFamily: "'Kanit', sans-serif", letterSpacing: "-0.3px" }}>
            Settings
          </div>
        </div>

        {/* Scrollable content */}
        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
          {visibleSettings.map((group, gi) => (
            <div key={gi} style={{ marginBottom: "8px" }}>
              <div style={{
                fontSize: "11px", fontWeight: "600", color: colors.muted,
                fontFamily: "'Kanit', sans-serif", letterSpacing: "0.8px",
                textTransform: "uppercase", padding: "12px 20px 6px",
              }}>
                {group.section}
              </div>
              {group.items.map((item, ii) => (
                <div
                  key={ii}
                  {...pressable(() => {
                    if (group.toggleOnly) { toggleNotification(item.label); return; }
                    if (item.label === "Edit Profile") setIsEditProfileOpen(true);
                    if (item.label === "Change Password") setIsChangePasswordConfirmOpen(true);
                    if (item.label === "Log Out") setIsLogoutConfirmOpen(true);
                    if (item.label === "Delete Account") setIsDeleteStep1Open(true);
                    if (item.label === "About Ponytail") setIsAboutOpen(true);
                    if (item.label === "Help Center") setIsHelpCenterOpen(true);
                    if (item.label === "Report a Problem") setIsReportOpen(true);
                    if (item.label === "My Music") setIsMyMusicOpen(true);
                    if (item.label === "My Playlists") setIsMyPlaylistsOpen(true);
                    if (item.label === "Blocked Users") setIsBlockedOpen(true);
                    if (item.label === "Download My Data") handleDownloadData();
                  })}
                  {...(group.toggleOnly ? { role: "switch", "aria-checked": !!notifications[item.label] } : {})}
                  style={{
                    display: "flex", alignItems: "center", gap: "14px",
                    padding: "13px 20px",
                    cursor: "pointer",
                    transition: "background 0.15s ease",
                    borderBottom: ii < group.items.length - 1 ? `1px solid ${colors.border}` : "none",
                  }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = colors.bgCard}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}
                >
                  <SettingIcon type={item.icon} danger={item.danger} />
                  <div style={{ flex: 1, fontSize: "14px", fontWeight: "500", color: item.danger ? "#ff6b6b" : colors.text, fontFamily: "'Kanit', sans-serif" }}>
                    {item.label}
                  </div>
                  {group.toggleOnly ? (
                    <Toggle on={!!notifications[item.label]} onToggle={() => toggleNotification(item.label)} />
                  ) : (
                    <>
                      {(item.value || libraryValue(item.label)) && (
                        <div style={{ fontSize: "12px", color: colors.muted, fontFamily: "'Kanit', sans-serif" }}>
                          {item.value || libraryValue(item.label)}
                        </div>
                      )}
                      {!item.danger && <ChevronRight />}
                    </>
                  )}
                </div>
              ))}
            </div>
          ))}
          <div style={{ height: "20px" }} />
        </div>

        {/* Edit Profile / Change Password / Help Center — slide in over the
        settings list, within this same panel's bounds (position: absolute +
        inset: 0 resolves against this div, its nearest positioned ancestor). */}
        <EditProfilePanel isOpen={isEditProfileOpen} onClose={() => setIsEditProfileOpen(false)} />
        <ChangePasswordPanel isOpen={isChangePasswordOpen} onClose={() => setIsChangePasswordOpen(false)} />
        <HelpCenterPanel isOpen={isHelpCenterOpen} onClose={() => setIsHelpCenterOpen(false)} />

        {/* Library lists — same slide-in-over-settings pattern as Edit Profile */}
        {isArtist && (
          <MyMusicLibraryPanel
            isOpen={isMyMusicOpen}
            onClose={() => setIsMyMusicOpen(false)}
            onEditTrack={(track) => setEditingTrack(track)}
            onUpload={() => setIsUploadOpen(true)}
          />
        )}
        <MyPlaylistsLibraryPanel
          isOpen={isMyPlaylistsOpen}
          onClose={() => setIsMyPlaylistsOpen(false)}
          onEditPlaylist={(playlist) => {
            setEditingPlaylist(playlist);
            setIsPlaylistEditorOpen(true);
          }}
        />
        <BlockedUsersPanel
          isOpen={isBlockedOpen}
          onClose={() => setIsBlockedOpen(false)}
          onCountChange={setBlockedCount}
        />
      </div>

      {/* Library editors — full width, siblings of the drawer (see state comment above) */}
      {isArtist && (
        <>
          <SongPanel
            isOpen={!!editingTrack}
            track={editingTrack}
            onClose={() => setEditingTrack(null)}
            onSaved={updateMyUploadLocal}
            onDeleted={removeMyUploadLocal}
          />
          <UploadTrackPanel
            isOpen={isUploadOpen}
            onClose={() => setIsUploadOpen(false)}
            onUploaded={() => refreshMyUploads()}
          />
        </>
      )}
      <PlaylistPanel
        isOpen={isPlaylistEditorOpen}
        playlist={editingPlaylist}
        onClose={() => {
          setIsPlaylistEditorOpen(false);
          setEditingPlaylist(null);
          refreshMyPlaylists();
        }}
        onCreated={addMyPlaylist}
      />

      {/* Log Out confirmation — deliberately a sibling of the 88%-wide sliding
      panel above (not nested inside it), so this bottom sheet spans the full
      screen card width like other bottom sheets in the app (UploadTrackPanel,
      SongPanel) instead of being confined to the settings drawer's own width. */}
      <LogoutConfirmModal
        isOpen={isLogoutConfirmOpen}
        onCancel={() => setIsLogoutConfirmOpen(false)}
        onConfirm={handleConfirmLogout}
      />

      {/* Change Password confirmation — same "are you sure?" pattern as logout,
      before the actual form (nested above) is ever shown. */}
      <LogoutConfirmModal
        isOpen={isChangePasswordConfirmOpen}
        onCancel={() => setIsChangePasswordConfirmOpen(false)}
        onConfirm={() => {
          setIsChangePasswordConfirmOpen(false);
          setIsChangePasswordOpen(true);
        }}
        title="Change your password?"
        message="You'll be asked for your current password and a new one."
        confirmLabel="Yes"
        cancelLabel="No"
      />

      {/* Delete Account, step 1 — plain "are you sure?" reusing the same generic
      modal as logout. Only "Yes" here advances to the real, irreversible
      confirmation below. */}
      <LogoutConfirmModal
        isOpen={isDeleteStep1Open}
        onCancel={() => setIsDeleteStep1Open(false)}
        onConfirm={() => {
          setIsDeleteStep1Open(false);
          setIsDeleteStep2Open(true);
        }}
        title="Delete your account?"
        message="This permanently removes your profile, playlists, and follows. You'll be asked to confirm once more."
        confirmLabel="Yes"
        cancelLabel="No"
      />

      {/* Delete Account, step 2 — the actual point of no return */}
      <DeleteAccountModal
        isOpen={isDeleteStep2Open}
        onCancel={() => setIsDeleteStep2Open(false)}
        onConfirmDelete={handleConfirmDeleteAccount}
      />

      {/* About Ponytail — purely informational, closes via its own "Got it!"
      button or the backdrop */}
      <AboutPonytailModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
      />

      {/* Report a Problem (see ReportProblemModal); a successful submit
      closes this and opens the ponyMechanic confirmation. */}
      <ReportProblemModal
        isOpen={isReportOpen}
        onCancel={() => setIsReportOpen(false)}
        onSubmitted={() => {
          setIsReportOpen(false);
          setIsReportReceivedOpen(true);
        }}
      />
      <ReportReceivedModal
        isOpen={isReportReceivedOpen}
        onClose={() => setIsReportReceivedOpen(false)}
      />
    </div>
  );
}