import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gift,
  HelpCircle,
  History,
  Home,
  Info,
  LogOut,
  Menu,
  MessageSquarePlus,
  ShieldAlert,
  Sparkles,
  Target,
  Trophy,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import Modal from '../components/ui/Modal';
import ForcePasswordChangeModal from '../components/auth/ForcePasswordChangeModal';

const AVATAR_BG = ['bg-teal-600', 'bg-rose-600', 'bg-indigo-600', 'bg-amber-600', 'bg-emerald-600'];
function getAvatarColor(name = '') {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return AVATAR_BG[sum % AVATAR_BG.length];
}
function getInitials(name = '') {
  return (name || 'VA').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
}

import { useAuth } from '../context/AuthContext';

export default function StudentLayout() {
  const { user, profile, unreadNotifications, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [coursesDropdownOpen, setCoursesDropdownOpen] = useState(false);
  const [xpDropdownOpen, setXpDropdownOpen] = useState(false);
  const [xpLoading, setXpLoading] = useState(false);
  const [xpLeaderboard, setXpLeaderboard] = useState(null);
  const [howXpOpen, setHowXpOpen] = useState(false);
  const profileRef = useRef(null);
  const coursesRef = useRef(null);
  const xpRef = useRef(null);

  const isSubjectPage = location.pathname.startsWith('/student/subjects/');
  const isCleanListPage =
    location.pathname === '/student/lectures' ||
    location.pathname === '/student/assignments' ||
    location.pathname === '/student/contests' ||
    location.pathname === '/student/quizzes';
  const hideSidebar = isSubjectPage || isCleanListPage;
  const isFullBleedPage =
    location.pathname === '/student' ||
    location.pathname === '/student/calendar' ||
    location.pathname === '/student/requests' ||
    location.pathname === '/student/targets' ||
    location.pathname === '/student/leaderboard' ||
    hideSidebar;

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    setCoursesDropdownOpen(false);
    setXpDropdownOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
      if (coursesRef.current && !coursesRef.current.contains(e.target)) {
        setCoursesDropdownOpen(false);
      }
      if (xpRef.current && !xpRef.current.contains(e.target)) {
        setXpDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleXpPopover = async () => {
    const next = !xpDropdownOpen;
    setXpDropdownOpen(next);
    if (next) {
      setXpLoading(true);
      try {
        const res = await api.get('/students/leaderboard?period=month');
        setXpLeaderboard(res.data);
      } catch {
        // fallback cleanly
      } finally {
        setXpLoading(false);
      }
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/student/scorecard', label: 'Scorecard', icon: Award },
    { to: '/student/timeline', label: 'My Timeline', icon: History },
    { to: '/student/targets', label: 'My Target', icon: Target },
    { to: '/student/calendar', label: 'Calendar', icon: Calendar },
    { to: '/student/requests', label: 'My Requests', icon: MessageSquarePlus },
    { to: '/student/leaderboard', label: 'Leaderboard', icon: Trophy },
    { to: '/student/qotd', label: 'Question of the Day', icon: HelpCircle },
    { to: '/student/notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { to: '/student/profile', label: 'Profile', icon: User },
  ];

  const subjects = user?.enrolledSubjects || [];
  const initials = (user?.fullName || 'VA')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-white flex flex-col text-slate-900">
      <ForcePasswordChangeModal />

      {/* Top Header matching exact reference bar */}
      <header className="sticky top-0 z-40 h-14 bg-white border-b border-slate-200/80 px-3 sm:px-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="relative" ref={coursesRef}>
            <button
              type="button"
              onClick={() => setCoursesDropdownOpen((v) => !v)}
              aria-expanded={coursesDropdownOpen}
              className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                coursesDropdownOpen ? 'border-[#2563EB] bg-blue-50/40' : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <img
                src="/logo.jpg"
                alt="Vashisth Academy"
                className="w-5 h-5 rounded object-contain"
              />
              <span className="text-xs font-bold text-slate-900 truncate max-w-[170px] sm:max-w-none">
                {user?.classId?.name || 'Class 12'} • Vashisth Academy
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${coursesDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {coursesDropdownOpen && (
              <div className="absolute left-0 mt-2 w-[300px] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden z-50">
                {/* Header */}
                <div className="px-4 py-3 border-b border-slate-100 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Your Courses</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Find your enrolled class &amp; subjects here
                    </p>
                  </div>
                  <Link
                    to="/student"
                    onClick={() => setCoursesDropdownOpen(false)}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline shrink-0"
                  >
                    Show All
                  </Link>
                </div>

                {/* Enrolled Class + Subjects List */}
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  <Link
                    to="/student"
                    onClick={() => setCoursesDropdownOpen(false)}
                    className="flex items-center justify-between px-4 py-3 bg-[#EFF6FF]/90 hover:bg-[#EFF6FF] transition-colors"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {user?.classId?.name || 'Class 12'} • Vashisth Academy
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">Enrolled</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </Link>

                  {subjects.map((subj) => (
                    <Link
                      key={subj._id}
                      to={`/student/subjects/${subj._id}`}
                      onClick={() => setCoursesDropdownOpen(false)}
                      className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{subj.name}</p>
                        <p className="text-[10px] text-slate-500">Enrolled • {subj.code}</p>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>

                {/* Footer Practice Hub row matching reference */}
                <Link
                  to="/student/qotd"
                  onClick={() => setCoursesDropdownOpen(false)}
                  className="flex items-center justify-between px-4 py-3 border-t border-slate-100 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-slate-900">Practice Hub</p>
                      <p className="text-[10px] text-slate-500">Solve Question of the Day &amp; earn XP</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Streak / Gift Icon */}
          <Link
            to="/student/targets"
            title={`${profile?.streakDays || 1}-day streak & targets`}
            className="hidden sm:inline-flex w-8 h-8 rounded-full bg-[#0D0F14] text-amber-400 items-center justify-center hover:opacity-90 transition-opacity"
          >
            <Gift className="w-4 h-4" />
          </Link>

          {/* Total XP Capsule + Monthly Leaderboard Popover */}
          <div className="relative" ref={xpRef}>
            <button
              type="button"
              onClick={toggleXpPopover}
              aria-expanded={xpDropdownOpen}
              aria-label="Toggle monthly leaderboard"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold text-slate-900 transition-colors ${
                xpDropdownOpen ? 'border-[#3F22D3] bg-indigo-50/40' : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <span className="text-slate-600 font-semibold hidden sm:inline">Total XP</span>
              <span className="w-4 h-4 rounded-full bg-[#F59E0B] text-white flex items-center justify-center">
                <Zap className="w-2.5 h-2.5 fill-current" />
              </span>
              <span className="tabular-nums">{(profile?.totalXP || 0).toLocaleString()}</span>
            </button>

            {xpDropdownOpen && (() => {
              const lbRows = xpLeaderboard?.leaderboard || [];
              const topFive = lbRows.slice(0, 5);
              const myRow = lbRows.find((r) => r.userId === user?._id);
              const monthTitle =
                xpLeaderboard?.monthTitle ||
                `${new Date().toLocaleDateString('en-US', { month: 'long' })}'${String(new Date().getFullYear()).slice(-2)}`;

              return (
                <div className="absolute right-0 mt-2.5 w-[335px] sm:w-[350px] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden z-50">
                  {/* Popover Header */}
                  <div className="relative p-4 pb-3 border-b border-slate-100">
                    <div className="absolute right-3 top-3 text-amber-400/70 pointer-events-none flex items-center gap-1">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-lg font-extrabold text-slate-900 leading-tight">
                      {monthTitle}
                      <br />
                      Leaderboard
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Solve, earn XP &amp; stay at the top
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setXpDropdownOpen(false);
                        setHowXpOpen(true);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#2563EB]"
                    >
                      <Info className="w-3.5 h-3.5" /> How XP Works
                    </button>
                  </div>

                  {/* Column Labels */}
                  <div className="grid grid-cols-12 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <div className="col-span-3">RANK</div>
                    <div className="col-span-6">NAME</div>
                    <div className="col-span-3 text-right">XP THIS MONTH</div>
                  </div>

                  {/* Top 5 Rows */}
                  {xpLoading && !xpLeaderboard ? (
                    <div className="py-6 text-center text-xs text-slate-400">Loading rankings...</div>
                  ) : topFive.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">No XP activity yet this month.</div>
                  ) : (
                    <div className="divide-y divide-slate-100/80 max-h-[225px] overflow-y-auto">
                      {topFive.map((r) => (
                        <div key={r.userId} className="grid grid-cols-12 items-center px-4 py-2.5 text-xs">
                          <div className="col-span-3 flex items-center gap-2 font-bold text-slate-700">
                            <span>{r.rank}</span>
                            <span className="text-slate-300 font-normal">–</span>
                          </div>
                          <div className="col-span-6 flex items-center gap-2 min-w-0">
                            {r.avatar ? (
                              <img src={resolveAssetUrl(r.avatar)} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                            ) : (
                              <span className={`w-6 h-6 rounded-full ${getAvatarColor(r.fullName)} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                                {getInitials(r.fullName)}
                              </span>
                            )}
                            <span className="font-medium text-slate-800 truncate">{r.fullName}</span>
                          </div>
                          <div className="col-span-3 flex items-center justify-end gap-1 font-bold text-slate-900 tabular-nums">
                            <span className="w-4 h-4 rounded-full bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
                              <Zap className="w-2.5 h-2.5 fill-current" />
                            </span>
                            {(r.displayXP ?? r.totalXP ?? 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Pinned Current User Row */}
                  {myRow && (
                    <div className="grid grid-cols-12 items-center px-4 py-2.5 text-xs bg-[#FEF3C7]/75 border-t border-amber-200/80">
                      <div className="col-span-3 flex items-center gap-1.5 font-extrabold text-slate-900">
                        <span>{myRow.rank}</span>
                        <span className="text-[10px] font-bold text-emerald-600">▲</span>
                      </div>
                      <div className="col-span-6 flex items-center gap-2 min-w-0">
                        {myRow.avatar ? (
                          <img src={resolveAssetUrl(myRow.avatar)} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
                        ) : (
                          <span className={`w-6 h-6 rounded-full ${getAvatarColor(myRow.fullName)} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}>
                            {getInitials(myRow.fullName)}
                          </span>
                        )}
                        <span className="font-bold text-slate-900 truncate">{myRow.fullName}</span>
                      </div>
                      <div className="col-span-3 flex items-center justify-end gap-1 font-extrabold text-slate-900 tabular-nums">
                        <span className="w-4 h-4 rounded-full bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
                          <Zap className="w-2.5 h-2.5 fill-current" />
                        </span>
                        {(myRow.displayXP ?? myRow.totalXP ?? 0).toLocaleString()}
                      </div>
                    </div>
                  )}

                  {/* Footer CTA */}
                  <Link
                    to="/student/leaderboard"
                    onClick={() => setXpDropdownOpen(false)}
                    className="block w-full py-2.5 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50 border-t border-slate-100"
                  >
                    Go to Leaderboard &gt;
                  </Link>
                </div>
              );
            })()}
          </div>

          <Modal isOpen={howXpOpen} onClose={() => setHowXpOpen(false)} title="How XP Works" maxWidth="max-w-md">
            <div className="space-y-3 text-xs text-slate-600">
              <p className="text-slate-700 font-medium">
                Earn XP every month across Vashisth Academy activities to climb the class leaderboard:
              </p>
              <ul className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <li className="flex justify-between"><span>Attending Scheduled Lectures</span><strong className="text-slate-900">+30 XP</strong></li>
                <li className="flex justify-between"><span>Submitting Assignments</span><strong className="text-slate-900">+40 to +120 XP</strong></li>
                <li className="flex justify-between"><span>Completing Quizzes</span><strong className="text-slate-900">+50 XP</strong></li>
                <li className="flex justify-between"><span>Contest Participation</span><strong className="text-slate-900">+100 to +200 XP</strong></li>
                <li className="flex justify-between"><span>Solving Question of the Day</span><strong className="text-slate-900">+20 XP</strong></li>
              </ul>
            </div>
          </Modal>

          {/* Leaderboard / Peers Icon */}
          <Link
            to="/student/leaderboard"
            aria-label="Leaderboard"
            className="relative p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <Users className="w-[18px] h-[18px]" />
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-blue-600" />
          </Link>

          {/* Notifications Bell */}
          <Link
            to="/student/notifications"
            aria-label="Notifications"
            className="relative p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F73918] text-white text-[9px] font-bold flex items-center justify-center">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </Link>

          {/* Profile Dropdown matching Image 11 */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              aria-expanded={profileMenuOpen}
              className="flex items-center gap-1.5 p-0.5 pr-1 rounded-full hover:bg-slate-100 transition-colors"
            >
              {user?.avatar ? (
                <img
                  src={resolveAssetUrl(user.avatar)}
                  alt={user.fullName}
                  className="w-7 h-7 rounded-full object-cover ring-2 ring-[#2563EB]"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#0D0F14] text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-[#2563EB]">
                  {initials}
                </div>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 z-50 space-y-3">
                <Link
                  to="/student/profile"
                  className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {user?.avatar ? (
                      <img src={resolveAssetUrl(user.avatar)} alt="" className="w-11 h-11 rounded-full object-cover ring-2 ring-[#2563EB]" />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#0D0F14] text-white font-bold flex items-center justify-center shrink-0 ring-2 ring-[#2563EB]">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{user?.fullName}</p>
                      <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>

                <Link
                  to="/student/profile"
                  className="block w-full text-center py-2 px-4 rounded-xl border border-[#2563EB] text-[#2563EB] text-xs font-bold hover:bg-blue-50 transition-colors"
                >
                  Update Profile
                </Link>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-700">My Subjects</span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                    {subjects.slice(0, 4).map((subj) => (
                      <Link
                        key={subj._id}
                        to={`/student/subjects/${subj._id}`}
                        className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <span className="truncate">{subj.name}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 flex relative bg-white">
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          />
        )}

        {/* Left Navigation Sidebar matching exact reference */}
        {!hideSidebar && (
          <aside
            className={`fixed lg:sticky top-14 left-0 z-30 h-[calc(100dvh-3.5rem)] bg-white border-r border-slate-200/80 flex flex-col transition-all duration-200 ${
              mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
            } ${collapsed ? 'lg:w-[68px]' : 'w-[228px]'}`}
          >
            <div className="px-3.5 pt-4 pb-3 flex items-center justify-between">
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {user?.classId?.name || 'Class 12'} • {user?.studentId || 'VA'}
                  </p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-600 text-[10px] font-bold">
                    Enrolled
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="hidden lg:inline-flex p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>

            <nav aria-label="Student navigation" className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1 no-scrollbar">
              {/* Home */}
              <NavLink
                to="/student"
                end
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`
                }
              >
                <Home className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Home</span>}
              </NavLink>

              {/* Subjects Box matching reference */}
              {!collapsed && subjects.length > 0 && (
                <div className="pt-2 pb-1">
                  <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400">
                    Subjects
                  </p>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-1.5 space-y-0.5">
                    {subjects.map((subj) => (
                      <NavLink
                        key={subj._id}
                        to={`/student/subjects/${subj._id}`}
                        className="block px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-slate-800 hover:bg-slate-50 transition-colors truncate"
                      >
                        {subj.name}
                      </NavLink>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 space-y-0.5">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <item.icon className="w-4 h-4 shrink-0 text-slate-500" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>
                    {!collapsed && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#F73918] text-white text-[10px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </nav>

            {/* Bottom pinned Share a Concern + Logout */}
            <div className="p-2.5 border-t border-slate-100 space-y-1">
              {!collapsed && (
                <Link
                  to="/student/requests"
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition-colors"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Share a Concern</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-rose-600 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Logout</span>}
              </button>
            </div>
          </aside>
        )}

        {/* Main Content */}
        <main className={`flex-1 min-w-0 ${isFullBleedPage ? '' : 'p-5 sm:p-8'}`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
