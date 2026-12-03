import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Compass,
  Flame,
  GraduationCap,
  PlayCircle,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import api from '../services/api';
import PublicNavbar from '../components/layout/PublicNavbar';
import { LoadingSpinner } from '../components/ui/StatusBadge';

function ClassIllustration({ number, accentColor }) {
  const tier = number <= 5 ? 'primary' : number <= 8 ? 'middle' : number <= 10 ? 'board' : 'senior';
  return (
    <div
      className="relative h-28 rounded-xl overflow-hidden flex items-center justify-between px-5 border border-slate-100"
      style={{
        background: `linear-gradient(135deg, ${accentColor}12 0%, #eef2ff 55%, #ffffff 100%)`,
      }}
    >
      <div>
        <span
          className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white shadow-2xs border border-slate-200/70"
          style={{ color: accentColor }}
        >
          {tier === 'primary'
            ? 'Foundations'
            : tier === 'middle'
              ? 'Explorer'
              : tier === 'board'
                ? 'Board Track'
                : 'Senior & Competitive'}
        </span>
        <p className="mt-2 font-display text-3xl font-extrabold text-slate-900 leading-none">
          {String(number).padStart(2, '0')}
        </p>
      </div>

      <svg width="78" height="78" viewBox="0 0 80 80" fill="none" aria-hidden="true" className="shrink-0 opacity-90">
        <circle cx="44" cy="40" r="28" fill={accentColor} fillOpacity="0.14" />
        <polygon points="40,12 64,26 64,54 40,68 16,54 16,26" fill="#FFFFFF" stroke={accentColor} strokeWidth="2.5" />
        {tier === 'primary' && (
          <path d="M29 44L36 33L44 41L52 29" stroke="#F73918" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {tier === 'middle' && (
          <path d="M30 40H50M40 30V50" stroke={accentColor} strokeWidth="3.2" strokeLinecap="round" />
        )}
        {tier === 'board' && (
          <path d="M29 41L36 48L52 32" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {tier === 'senior' && (
          <path d="M28 46C32 30 48 30 52 46M34 32L46 48" stroke="#E5A413" strokeWidth="3" strokeLinecap="round" />
        )}
      </svg>
    </div>
  );
}

export default function LandingPage() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/public/landing')
      .then(({ data }) => {
        setClasses(data.classes || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <PublicNavbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-white border-b border-slate-200/80">
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, #3F22D3 0%, #F73918 65%, transparent 100%)' }}
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-indigo-50/80 border border-indigo-100">
              <img src="/logo.jpg" alt="Vashisth Academy" className="w-8 h-8 rounded-lg object-contain bg-white p-0.5" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#3F22D3]">
                Classes 1–12 Full-Stack Learning Portal
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.08]">
              Learn. Practice. <span className="text-[#3F22D3]">Achieve.</span>
            </h1>

            <p className="text-lg text-slate-600 max-w-2xl leading-relaxed">
              Vashisth Academy unites structured video lectures, graded assignments, live competitive contests,
              configurable weighted scorecards, and real-time progress analytics—engineered for students from{' '}
              <strong className="text-slate-900">Class 1 to Class 12</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#classes"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#3F22D3] hover:bg-[#331BB3] text-white font-semibold text-sm shadow-md shadow-indigo-500/20 transition-all"
              >
                <Compass className="w-4 h-4" />
                <span>Explore Classes</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-all"
              >
                <span>Student Login</span>
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-sm transition-all"
              >
                <span>Register</span>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-slate-100">
              <div>
                <p className="font-display text-2xl font-extrabold text-slate-900">1–12</p>
                <p className="text-xs text-slate-500 font-medium">Structured Classes</p>
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold text-[#F73918]">2x XP</p>
                <p className="text-xs text-slate-500 font-medium">Gamified Mastery</p>
              </div>
              <div>
                <p className="font-display text-2xl font-extrabold text-emerald-600">Live</p>
                <p className="text-xs text-slate-500 font-medium">Scorecards & Contests</p>
              </div>
            </div>
          </motion.div>

          {/* Portal Preview Card Inspired by Reference Screenshots */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="rounded-3xl bg-[#0D0F14] text-white p-6 shadow-2xl border border-slate-800 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img src="/logo.jpg" alt="" className="w-9 h-9 rounded-xl bg-white p-0.5 object-contain" />
                  <div>
                    <p className="text-sm font-bold">Vashisth Student Portal</p>
                    <p className="text-[11px] text-slate-400">Personal Learning Cockpit</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-bold border border-amber-500/30">
                  <Zap className="w-3.5 h-3.5" /> 2,480 XP
                </span>
              </div>

              <div className="rounded-2xl p-4 bg-gradient-to-r from-[#3F22D3] to-[#6339F5] flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/20">
                    Live Today
                  </span>
                  <p className="mt-1.5 font-bold text-sm">Weekly Mastery Contest & QOTD</p>
                  <p className="text-xs text-indigo-100 mt-0.5">Earn up to +200 XP & climb the class rank</p>
                </div>
                <Trophy className="w-10 h-10 text-amber-300 shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
                  <p className="text-[11px] text-slate-400">Lectures Mastery</p>
                  <p className="text-xl font-bold mt-1">93% <span className="text-xs font-normal text-emerald-400">Completed</span></p>
                </div>
                <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
                  <p className="text-[11px] text-slate-400">Weighted Scorecard</p>
                  <p className="text-xl font-bold mt-1">9.0 <span className="text-xs font-normal text-amber-300">GPA (A+)</span></p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-800">
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#F73918]" /> 7-Day Study Streak
                </span>
                <Link to="/login" className="text-indigo-300 hover:text-white font-semibold inline-flex items-center gap-1">
                  Open Portal <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Classes 1 to 12 Section */}
      <section id="classes" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3F22D3]">
              <GraduationCap className="w-4 h-4" /> Academic Programs
            </span>
            <h2 className="font-display text-3xl font-extrabold text-slate-900 mt-1">
              Explore Classes 1 to 12
            </h2>
            <p className="text-slate-600 mt-1.5 max-w-2xl">
              Select your class to view structured subjects, published courses, faculty mentors, and academic announcements.
            </p>
          </div>
          <Link
            to="/register"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3F22D3] hover:underline shrink-0"
          >
            Enroll as a New Student <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading Vashisth Academy classes..." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {classes.map((cls, idx) => (
              <motion.div
                key={cls._id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.25) }}
                className="group bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:shadow-lg hover:border-indigo-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <ClassIllustration number={cls.number} accentColor={cls.accentColor || '#3F22D3'} />
                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-slate-900">{cls.name}</h3>
                      <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                        {cls.subjects?.length || 0} Subjects
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {cls.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(cls.subjects || []).slice(0, 3).map((subj) => (
                        <span
                          key={subj._id}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700"
                        >
                          {subj.name}
                        </span>
                      ))}
                      {(cls.subjects || []).length > 3 && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-indigo-50 text-[#3F22D3]">
                          +{cls.subjects.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <Link
                  to={`/classes/${cls.slug}`}
                  className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 group-hover:bg-[#3F22D3] text-white text-xs font-semibold transition-colors"
                >
                  <span>Explore Class</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Feature Architecture Section */}
      <section id="features" className="bg-white border-t border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F73918]">
              <Sparkles className="w-4 h-4" /> Complete Academic Workspace
            </span>
            <h2 className="font-display text-3xl font-extrabold text-slate-900 mt-2">
              Designed Like a Modern Tech Learning Portal
            </h2>
          </div>

          <div id="architecture" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: PlayCircle,
                title: 'Subject Dashboards & Video Player',
                desc: 'Each subject features its own Overview, Lectures, Assignments, Quizzes, Contests, and Mock Interviews with persistent playback tracking.',
                color: '#3F22D3',
              },
              {
                icon: ClipboardCheck,
                title: 'Assignments & Auto-Graded Quizzes',
                desc: 'Submit text, code, or file uploads. Attempt timed MCQ, multi-select, true/false, and short-answer quizzes with instant explanations.',
                color: '#F73918',
              },
              {
                icon: Award,
                title: 'Configurable Weighted Scorecards',
                desc: 'Track Class Participation, Assignments, Contests, Mid-Sem, and Semester Exams with configurable weightages, GPA, and attendance cutoffs.',
                color: '#E5A413',
              },
              {
                icon: Trophy,
                title: 'Live Contests & Class Leaderboards',
                desc: 'Compete in timed Assignment & Quiz Contests, solve daily Question of the Day challenges, and climb your class XP leaderboard.',
                color: '#10B981',
              },
              {
                icon: Code2,
                title: 'Mock Interviews & Personal Targets',
                desc: 'Practice oral & coding mock interviews, set weekly learning targets, and track your chronological study timeline.',
                color: '#0EA5E9',
              },
              {
                icon: CheckCircle2,
                title: 'Dedicated Administrator Console',
                desc: 'Full control over students, classes 1–12, lectures, evaluations, CSV marks import/export, attendance, and real-time announcements.',
                color: '#0D0F14',
              },
            ].map((feat) => (
              <div key={feat.title} className="rounded-2xl border border-slate-200 p-6 bg-slate-50/50 hover:bg-white hover:shadow-md transition-all">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white mb-4"
                  style={{ backgroundColor: feat.color }}
                >
                  <feat.icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">{feat.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-[#0D0F14] text-slate-400 py-8 border-t border-slate-800 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2.5">
            <img src="/logo.jpg" alt="" className="w-7 h-7 rounded-lg bg-white p-0.5 object-contain" />
            <span className="font-semibold text-white">Vashisth Academy</span>
            <span>— Learn. Practice. Achieve.</span>
          </div>
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} Vashisth Academy LMS. Classes 1–12 Academic Platform.
          </p>
        </div>
      </footer>
    </div>
  );
}
