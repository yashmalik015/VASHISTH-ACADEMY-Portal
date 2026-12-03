import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LayoutDashboard, LogIn, UserPlus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function PublicNavbar() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 group">
          <img
            src="/logo.jpg"
            alt="Vashisth Academy Logo"
            className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shadow-xs"
          />
          <div>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 block leading-none">
              VASHISTH <span className="text-[#3F22D3]">ACADEMY</span>
            </span>
            <span className="text-[11px] font-medium text-slate-500">Learn. Practice. Achieve.</span>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
          <a href="/#classes" className="hover:text-[#3F22D3] transition-colors">
            Classes 1–12
          </a>
          <a href="/#features" className="hover:text-[#3F22D3] transition-colors">
            Portal Features
          </a>
          <a href="/#architecture" className="hover:text-[#3F22D3] transition-colors">
            Scorecard & XP
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <button
              type="button"
              onClick={() => navigate(user.role === 'admin' ? '/admin' : '/student')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white text-sm font-semibold shadow-sm transition-all"
            >
              {user.role === 'admin' ? <ShieldCheck className="w-4 h-4" /> : <LayoutDashboard className="w-4 h-4" />}
              <span>{user.role === 'admin' ? 'Admin Console' : 'Go to Portal'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Student Login</span>
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white text-sm font-semibold shadow-sm transition-all"
              >
                <UserPlus className="w-4 h-4" />
                <span>Register</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
