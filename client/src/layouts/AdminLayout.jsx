import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  ClipboardList,
  FileQuestion,
  GraduationCap,
  HelpCircle,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  PlayCircle,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ForcePasswordChangeModal from '../components/auth/ForcePasswordChangeModal';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/classes', label: 'Classes', icon: GraduationCap },
  { to: '/admin/subjects', label: 'Subjects', icon: BookOpen },
  { to: '/admin/lectures', label: 'Lectures', icon: PlayCircle },
  { to: '/admin/assignments', label: 'Assignments', icon: ClipboardList },
  { to: '/admin/questions', label: 'Questions', icon: FileQuestion },
  { to: '/admin/quizzes', label: 'Quizzes', icon: HelpCircle },
  { to: '/admin/contests', label: 'Contests', icon: Trophy },
  { to: '/admin/mock-interviews', label: 'Mock Interviews', icon: MessageSquare },
  { to: '/admin/scorecards', label: 'Scorecards', icon: Award },
  { to: '/admin/attendance', label: 'Attendance', icon: CheckSquare },
  { to: '/admin/calendar', label: 'Calendar', icon: Calendar },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/requests', label: 'Requests', icon: MessageSquarePlus },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/admin/access', label: 'Admin Access', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <ForcePasswordChangeModal />

      <header className="sticky top-0 z-40 h-16 bg-[#0D0F14] text-white border-b border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle admin sidebar"
            className="lg:hidden p-2 rounded-xl text-slate-300 hover:bg-slate-800"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link to="/admin" className="flex items-center gap-2.5">
            <img src="/logo.jpg" alt="Vashisth Academy" className="w-9 h-9 rounded-xl bg-white p-0.5 object-contain" />
            <div>
              <span className="font-display text-sm font-extrabold tracking-tight block leading-none">
                VASHISTH ACADEMY
              </span>
              <span className="text-[11px] text-amber-300 font-semibold inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Administrator Console
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-block text-xs text-slate-300">{user?.email}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-600 text-xs font-semibold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {mobileOpen && (
          <div onClick={() => setMobileOpen(false)} className="fixed inset-0 bg-slate-950/60 z-30 lg:hidden" />
        )}

        <aside
          className={`fixed lg:sticky top-16 left-0 z-30 h-[calc(100dvh-4rem)] w-64 bg-[#0D0F14] text-slate-300 border-r border-slate-800 flex flex-col transition-transform duration-200 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <nav aria-label="Administrator sections" className="flex-1 overflow-y-auto p-3 space-y-0.5">
            {ADMIN_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#3F22D3] text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`
                }
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
