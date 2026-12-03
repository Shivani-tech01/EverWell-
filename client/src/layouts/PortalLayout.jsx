import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  HeartPulse,
  LogOut,
  Bell,
  Menu,
  X,
  ShieldCheck,
  Database,
  Check,
  Settings,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { Modal, BannerNotice } from '../components/common/UIPrimitives.jsx';

export default function PortalLayout({
  portalTitle,
  portalSubtitle,
  brandSubtitle = 'Recovery Coordination',
  trustMessage = 'Trusted. Secure. Better Care.',
  headerPillLabel = '',
  headerRightExtra = null,
  sidebarWidget = null,
  navItems,
  children,
}) {
  const { user, logout, integrations, unreadNotifications, refreshMe } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    preferred_language: user?.preferred_language || 'en',
  });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState(null);

  const handleToggleNotifs = async () => {
    const nextState = !notifOpen;
    setNotifOpen(nextState);
    if (nextState) {
      try {
        const res = await api.notifications();
        setNotifs(res.notifications || []);
      } catch {
        setNotifs([]);
      }
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      refreshMe();
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const openProfileModal = () => {
    setProfileForm({
      full_name: user?.full_name || '',
      phone: user?.phone || '',
      preferred_language: user?.preferred_language || 'en',
    });
    setProfileFeedback(null);
    setProfileOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileFeedback(null);
    try {
      await api.updateMe(profileForm);
      await refreshMe();
      setProfileFeedback({ type: 'success', text: 'Account preferences saved.' });
    } catch (err) {
      setProfileFeedback({ type: 'danger', text: err.message });
    } finally {
      setProfileBusy(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-skybrand-100 bg-white text-slate-700">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-skybrand-400 to-skybrand-600 text-white shadow-skybtn">
          <HeartPulse className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-base font-extrabold tracking-tight text-navy-900 leading-tight">EVERWELL</p>
          <p className="truncate text-[11px] font-medium text-slate-400">{brandSubtitle}</p>
        </div>
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-gradient-to-r from-skybrand-500 to-skybrand-600 text-white shadow-skybtn'
                    : 'text-slate-600 hover:bg-skybrand-50 hover:text-skybrand-600'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {Number(item.badge) > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}

        <div className="my-3 border-t border-skybrand-100 pt-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              openProfileModal();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-skybrand-50 hover:text-skybrand-600"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </nav>

      {/* Optional Widget & Trust Footer */}
      <div className="p-4 space-y-3">
        {sidebarWidget}

        {integrations?.mode === 'DEMO_MODE' && (
          <div className="rounded-xl border border-skybrand-200/80 bg-skybrand-50/70 px-3 py-2 text-[11px] text-navy-800">
            <div className="flex items-center gap-1.5 font-semibold text-skybrand-600">
              <Database className="h-3.5 w-3.5" />
              Demo Mode Active
            </div>
            <p className="mt-0.5 text-slate-500">Fictional seed data persisted locally.</p>
          </div>
        )}

        <div className="flex items-center gap-2.5 rounded-2xl border border-skybrand-100 bg-skybrand-50/80 px-3.5 py-3 text-xs text-navy-900">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-white text-skybrand-600 shadow-xs">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <p className="text-[11px] font-semibold leading-snug text-navy-800">{trustMessage}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-navy-900/40 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full w-72 max-w-[85vw] overflow-y-auto">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-skybrand-100/80 bg-white/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-skybrand-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-navy-900">{portalTitle}</p>
              {portalSubtitle && <p className="hidden truncate text-[11px] text-slate-500 sm:block">{portalSubtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {headerRightExtra}

            <div className="relative">
              <button
                onClick={handleToggleNotifs}
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-skybrand-100 bg-white text-slate-600 shadow-xs transition hover:bg-skybrand-50 hover:text-skybrand-600"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 ew-card shadow-elevated z-40 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-skybrand-100 bg-skybrand-50/50 px-4 py-3">
                    <span className="text-sm font-bold text-navy-900">Notifications</span>
                    <button onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-80 divide-y divide-skybrand-50 overflow-y-auto">
                    {notifs.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      notifs.map((n) => (
                        <div
                          key={n.id}
                          className={`flex items-start justify-between gap-2 px-4 py-3 ${
                            n.is_read ? 'bg-white' : 'bg-skybrand-50/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-navy-900">{n.title}</p>
                            <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                            <p className="mt-1 text-[10px] text-slate-400">
                              {new Date(n.created_at).toLocaleString()}
                            </p>
                          </div>
                          {!n.is_read && (
                            <button
                              onClick={() => handleMarkRead(n.id)}
                              className="shrink-0 rounded-lg p-1 text-skybrand-600 hover:bg-skybrand-100"
                              title="Mark as read"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={openProfileModal}
              className="flex items-center gap-2 rounded-full border border-skybrand-200/80 bg-white py-1 pl-1.5 pr-3 shadow-xs transition hover:border-skybrand-300 hover:bg-skybrand-50"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-skybrand-500 to-navy-800 text-[11px] font-bold text-white">
                {user?.avatar_initials || 'EW'}
              </div>
              <span className="hidden max-w-[140px] truncate text-xs font-semibold text-navy-900 sm:inline">
                {headerPillLabel || user?.full_name}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-3.5 py-5 sm:px-6 sm:py-6 lg:px-8 max-w-7xl w-full mx-auto min-w-0">{children}</main>
      </div>

      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="Account & Language Settings"
        subtitle={user?.email}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          {profileFeedback && <BannerNotice variant={profileFeedback.type}>{profileFeedback.text}</BannerNotice>}
          <div>
            <label className="ew-label">Full Name</label>
            <input
              required
              minLength={2}
              className="ew-input"
              value={profileForm.full_name}
              onChange={(e) => setProfileForm((f) => ({ ...f, full_name: e.target.value }))}
            />
          </div>
          <div>
            <label className="ew-label">Phone</label>
            <input
              className="ew-input"
              value={profileForm.phone}
              onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>
          <div>
            <label className="ew-label">Preferred Language</label>
            <select
              className="ew-input"
              value={profileForm.preferred_language}
              onChange={(e) => setProfileForm((f) => ({ ...f, preferred_language: e.target.value }))}
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
          </div>
          <button type="submit" disabled={profileBusy} className="ew-btn-primary w-full">
            {profileBusy ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
