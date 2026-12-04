import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import api, { isSafeUrl, resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/ui/StatusBadge';

const HOURS = Array.from({ length: 13 }, (_, i) => 8 + i); // 8 AM .. 8 PM (20:00)
const HOUR_HEIGHT = 64; // px per hour

function formatHourLabel(hour24) {
  if (hour24 === 12) return '12 PM';
  if (hour24 > 12) return `${hour24 - 12} PM`;
  return `${hour24} AM`;
}

function getStartOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay()); // Sunday
  return d;
}

function getEventStyle(ev, idx) {
  const type = ev.type || 'event';
  if (type === 'assignment') {
    return 'bg-[#FEF3C7] text-slate-900 border border-amber-200';
  }
  if (type === 'quiz' || type === 'contest') {
    return 'bg-[#F3E8FF] text-slate-900 border border-purple-200';
  }
  if (type === 'exam') {
    return 'bg-[#FFE4E6] text-rose-950 border border-rose-200';
  }
  // Alternate crisp Newton Blue & Emerald Green for lectures/labs
  return idx % 2 === 0
    ? 'bg-[#0266FF] text-white'
    : 'bg-[#00994D] text-white';
}

export default function CalendarPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('weekly'); // 'weekly' | 'monthly' | 'daily'
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [subjectDropdownOpen, setSubjectDropdownOpen] = useState(false);
  const [activeEvent, setActiveEvent] = useState(null);
  const [popoverCoords, setPopoverCoords] = useState(null);
  const [expandedTopicIdx, setExpandedTopicIdx] = useState(null);
  const dropdownRef = useRef(null);

  const openEventPopover = (ev, e) => {
    setExpandedTopicIdx(null);
    setActiveEvent(ev);
    if (e?.currentTarget && typeof window !== 'undefined' && window.innerWidth >= 768) {
      const rect = e.currentTarget.getBoundingClientRect();
      const cardWidth = 370;
      const cardHeight = 460;
      let left = rect.right + 12;
      if (left + cardWidth > window.innerWidth - 16) {
        left = Math.max(16, rect.left - cardWidth - 12);
      }
      const top = Math.max(16, Math.min(window.innerHeight - cardHeight - 16, rect.top - 40));
      setPopoverCoords({ top, left });
    } else {
      setPopoverCoords(null);
    }
  };

  const closeEventPopover = () => {
    setActiveEvent(null);
    setPopoverCoords(null);
    setExpandedTopicIdx(null);
  };

  const enrolledSubjects = user?.enrolledSubjects || [];

  useEffect(() => {
    setSelectedSubjects(enrolledSubjects.map((s) => s._id));
  }, [enrolledSubjects.length]);

  useEffect(() => {
    api
      .get('/students/calendar')
      .then((res) => setEvents(res.data.events || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const close = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setSubjectDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const filteredEvents = useMemo(() => {
    if (selectedSubjects.length === 0) return events;
    return events.filter((ev) => {
      const sid = ev.subject?._id || ev.subject;
      if (!sid) return true;
      return selectedSubjects.includes(sid);
    });
  }, [events, selectedSubjects]);

  const weekStart = useMemo(() => getStartOfWeek(cursorDate), [cursorDate]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(weekStart);
        d.setDate(weekStart.getDate() + i);
        return d;
      }),
    [weekStart]
  );

  const monthDays = useMemo(() => {
    const first = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const start = getStartOfWeek(first);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const headerRangeLabel = useMemo(() => {
    if (view === 'monthly') {
      return cursorDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    if (view === 'daily') {
      return cursorDate.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    }
    const first = weekDays[0];
    const last = weekDays[6];
    const m1 = first.toLocaleDateString(undefined, { month: 'short' });
    const m2 = last.toLocaleDateString(undefined, { month: 'short' });
    return m1 === m2 ? `${m1} ${first.getFullYear()}` : `${m1} - ${m2} ${last.getFullYear()}`;
  }, [view, cursorDate, weekDays]);

  const stepDate = (dir) => {
    const d = new Date(cursorDate);
    if (view === 'monthly') d.setMonth(d.getMonth() + dir);
    else if (view === 'daily') d.setDate(d.getDate() + dir);
    else d.setDate(d.getDate() + dir * 7);
    setCursorDate(d);
  };

  const toggleSubjectFilter = (id) => {
    setSelectedSubjects((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  if (loading) return <LoadingSpinner label="Loading calendar timetable..." />;

  const todayStr = new Date().toDateString();

  return (
    <div className="bg-white min-h-[calc(100dvh-3.5rem)] flex flex-col">
      {/* Top Calendar Toolbar matching reference screenshot */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
          >
            Today
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepDate(-1)}
              aria-label="Previous period"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => stepDate(1)}
              aria-label="Next period"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <h1 className="text-sm font-bold text-slate-900 ml-1">{headerRangeLabel}</h1>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Weekly / Monthly / Daily Toggle */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {[
              { key: 'weekly', label: 'Weekly' },
              { key: 'monthly', label: 'Monthly' },
              { key: 'daily', label: 'Daily' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  view === item.key
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Subject Filter Dropdown ("X selected v") */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setSubjectDropdownOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>{selectedSubjects.length || enrolledSubjects.length} selected</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {subjectDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-xl p-2 z-30 space-y-1">
                {enrolledSubjects.map((s) => (
                  <label
                    key={s._id}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSubjects.includes(s._id)}
                      onChange={() => toggleSubjectFilter(s._id)}
                    />
                    <span className="truncate">{s.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* WEEKLY & DAILY TIMETABLE GRID */}
      {(view === 'weekly' || view === 'daily') && (() => {
        const displayDays = view === 'daily' ? [cursorDate] : weekDays;
        return (
          <div className="flex-1 overflow-auto">
            <div className={view === 'weekly' ? 'min-w-[780px]' : 'w-full'}>
              {/* Day Header Row */}
              <div
                className="grid border-b border-slate-200 bg-white sticky top-0 z-20"
                style={{ gridTemplateColumns: `64px repeat(${displayDays.length}, minmax(0, 1fr))` }}
              >
                <div className="border-r border-slate-100" />
                {displayDays.map((day) => {
                  const isToday = day.toDateString() === todayStr;
                  return (
                    <div
                      key={day.toDateString()}
                      className={`py-2.5 text-center border-r border-slate-100 last:border-r-0 ${
                        isToday ? 'bg-[#EFF6FF]/65' : ''
                      }`}
                    >
                      <p className="text-[11px] font-medium text-slate-500">
                        {day.toLocaleDateString(undefined, { weekday: 'short' })}
                      </p>
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 mt-0.5 rounded-full text-xs font-bold ${
                          isToday ? 'bg-[#2563EB] text-white' : 'text-slate-900'
                        }`}
                      >
                        {day.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Hourly Timetable Body */}
              <div
                className="grid relative"
                style={{ gridTemplateColumns: `64px repeat(${displayDays.length}, minmax(0, 1fr))` }}
              >
                {/* Time Labels Column */}
                <div className="border-r border-slate-100 bg-white">
                  {HOURS.map((hr) => (
                    <div
                      key={hr}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      className="pr-2 pt-1 text-right text-[11px] font-medium text-slate-400 border-b border-slate-100/70"
                    >
                      {formatHourLabel(hr)}
                    </div>
                  ))}
                </div>

                {/* Day Columns */}
                {displayDays.map((day) => {
                  const isToday = day.toDateString() === todayStr;
                  const dayEvents = filteredEvents.filter(
                    (ev) => new Date(ev.startTime).toDateString() === day.toDateString()
                  );

                  return (
                    <div
                      key={day.toDateString()}
                      className={`relative border-r border-slate-100 last:border-r-0 ${
                        isToday ? 'bg-[#EFF6FF]/55' : 'bg-white'
                      }`}
                      style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                    >
                      {/* Horizontal Hour Grid Lines */}
                      {HOURS.map((hr) => (
                        <div
                          key={hr}
                          style={{ height: `${HOUR_HEIGHT}px` }}
                          className="border-b border-slate-100/80"
                        />
                      ))}

                      {/* Event Blocks */}
                      {dayEvents.map((ev, idx) => {
                        const start = new Date(ev.startTime);
                        const end = new Date(ev.endTime || ev.startTime);
                        const startFloat = start.getHours() + start.getMinutes() / 60;
                        const clampedStart = Math.max(8, Math.min(19.5, startFloat));
                        const rawDurationHrs = Math.max(0.9, (end - start) / 3600000);
                        const durationHrs = Math.min(3, rawDurationHrs);

                        const topPx = (clampedStart - 8) * HOUR_HEIGHT + 2;
                        const heightPx = Math.max(54, durationHrs * HOUR_HEIGHT - 4);

                        return (
                          <button
                            key={ev._id}
                            type="button"
                            onClick={(e) => openEventPopover(ev, e)}
                            style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                            className={`absolute left-1 right-1 rounded-lg px-2.5 py-1.5 text-left shadow-2xs overflow-hidden transition-transform hover:scale-[1.01] hover:z-10 ${getEventStyle(
                              ev,
                              idx
                            )}`}
                          >
                            <p className="text-[11px] font-bold truncate leading-tight">
                              {ev.subject?.name ? `${ev.subject.name}: ` : ''}{ev.title}
                            </p>
                            {ev.topic && (
                              <p className="text-[10px] opacity-90 truncate">
                                {ev.topic}
                              </p>
                            )}
                            <p className="text-[10px] opacity-90 truncate mt-0.5">
                              {start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              {ev.endTime && ev.endTime !== ev.startTime
                                ? ` - ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                : ''}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MONTHLY VIEW */}
      {view === 'monthly' && (
        <div className="flex-1 p-4 sm:p-6">
          <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-xl overflow-hidden">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2 text-center text-[11px] font-bold uppercase text-slate-500 bg-slate-50 border-r border-b border-slate-200">
                {d}
              </div>
            ))}
            {monthDays.map((day) => {
              const isToday = day.toDateString() === todayStr;
              const isCurrMonth = day.getMonth() === cursorDate.getMonth();
              const dayEvents = filteredEvents.filter(
                (ev) => new Date(ev.startTime).toDateString() === day.toDateString()
              );

              return (
                <div
                  key={day.toDateString()}
                  className={`min-h-[110px] p-2 border-r border-b border-slate-200 space-y-1 ${
                    isToday ? 'bg-[#EFF6FF]/60' : isCurrMonth ? 'bg-white' : 'bg-slate-50/60'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                      isToday
                        ? 'bg-[#2563EB] text-white'
                        : isCurrMonth
                          ? 'text-slate-900'
                          : 'text-slate-400'
                    }`}
                  >
                    {day.getDate()}
                  </span>
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev, idx) => (
                      <button
                        key={ev._id}
                        type="button"
                        onClick={(e) => openEventPopover(ev, e)}
                        className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold truncate ${getEventStyle(
                          ev,
                          idx
                        )}`}
                      >
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && (
                      <p className="text-[10px] font-bold text-[#2563EB]">
                        +{dayEvents.length - 3} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Class / Schedule Floating Detail Popover matching reference */}
      {activeEvent && (() => {
        const start = new Date(activeEvent.startTime);
        const end = new Date(activeEvent.endTime || activeEvent.startTime);
        const dateLabel = start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const startTimeStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const endTimeStr = activeEvent.endTime && activeEvent.endTime !== activeEvent.startTime
          ? ` - ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : '';
        const topics = Array.isArray(activeEvent.topics) && activeEvent.topics.length > 0
          ? activeEvent.topics
          : activeEvent.topic
            ? activeEvent.topic.split(',').map((t) => ({ title: t.trim(), completed: false, description: activeEvent.description || '' })).filter((t) => t.title)
            : [];
        const completedTopicsCount = topics.filter((t) => t.completed).length;
        const notesTarget = activeEvent.notesUrl || (activeEvent.lectureId ? `/student/lectures/${activeEvent.lectureId}` : activeEvent.subject?._id ? `/student/subjects/${activeEvent.subject._id}` : '');

        return (
          <div className="fixed inset-0 z-50" onClick={closeEventPopover}>
            <div className="fixed inset-0 bg-slate-900/10 md:bg-transparent" aria-hidden="true" />
            <div
              role="dialog"
              aria-label={activeEvent.title || 'Class Schedule Detail'}
              onClick={(e) => e.stopPropagation()}
              style={
                popoverCoords
                  ? { top: `${popoverCoords.top}px`, left: `${popoverCoords.left}px`, position: 'fixed' }
                  : undefined
              }
              className={`z-50 w-[calc(100%-2rem)] max-w-[370px] bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden ${
                popoverCoords ? '' : 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
              }`}
            >
              {/* Top Header */}
              <div className="p-4 pb-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB] text-[11px] font-semibold truncate max-w-[180px]">
                      {activeEvent.subject?.name || activeEvent.type || 'Class'}
                    </span>
                    {activeEvent.roomNo && (
                      <span className="text-[11px] font-semibold text-slate-700">
                        Room No: {activeEvent.roomNo}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={closeEventPopover}
                    aria-label="Close class details"
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <h2 className="text-[15px] font-bold text-slate-900 leading-snug">
                    {activeEvent.topic || activeEvent.title}
                  </h2>
                  {activeEvent.topic && activeEvent.title && activeEvent.topic !== activeEvent.title && (
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{activeEvent.title}</p>
                  )}
                  <p className="text-[11px] font-medium text-slate-500 mt-1.5">
                    {dateLabel} &nbsp;•&nbsp; {startTimeStr}{endTimeStr}
                  </p>
                </div>

                {/* Action Buttons matching reference */}
                <div className="space-y-2 pt-1">
                  {isSafeUrl(activeEvent.meetingUrl) ? (
                    <a
                      href={activeEvent.meetingUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="w-full py-2.5 px-4 rounded-xl bg-[#0266FF] hover:bg-[#0052CC] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Video className="w-4 h-4" />
                      Join Class
                    </a>
                  ) : activeEvent.linkUrl ? (
                    <Link
                      to={activeEvent.linkUrl}
                      onClick={closeEventPopover}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#0266FF] hover:bg-[#0052CC] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      {activeEvent.type === 'lecture' ? 'Open Class / Lecture' : 'Open Activity'}
                    </Link>
                  ) : null}

                  {notesTarget ? (
                    resolveAssetUrl(activeEvent.notesUrl) ? (
                      <a
                        href={resolveAssetUrl(activeEvent.notesUrl)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-slate-400" />
                        Class Notes
                      </a>
                    ) : (
                      <Link
                        to={notesTarget}
                        onClick={closeEventPopover}
                        className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-slate-400" />
                        Class Notes
                      </Link>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed"
                    >
                      <FileText className="w-4 h-4" />
                      Class Notes
                    </button>
                  )}
                </div>
              </div>

              {/* Topics Checklist Section */}
              {topics.length > 0 && (
                <div className="border-t border-slate-100 px-4 py-3 bg-slate-50/50 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {topics.length} {topics.length === 1 ? 'Topic' : 'Topics'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {completedTopicsCount}/{topics.length} Topics Completed
                    </span>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                    {topics.map((tp, idx) => {
                      const isExpanded = expandedTopicIdx === idx;
                      return (
                        <div
                          key={`${tp.title}-${idx}`}
                          className="rounded-xl border border-slate-200/80 bg-white overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedTopicIdx(isExpanded ? null : idx)}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {tp.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
                              )}
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {tp.title}
                              </span>
                            </div>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isExpanded && (
                            <div className="px-3 pb-2.5 pt-0.5 text-[11px] text-slate-600 border-t border-slate-100 space-y-1.5">
                              <p>{tp.description || activeEvent.description || `Scheduled topic under ${activeEvent.subject?.name || 'this subject'}.`}</p>
                              {(tp.lectureId || activeEvent.linkUrl) && (
                                <Link
                                  to={tp.lectureId ? `/student/lectures/${tp.lectureId}` : activeEvent.linkUrl}
                                  onClick={closeEventPopover}
                                  className="inline-block text-[#2563EB] font-semibold hover:underline"
                                >
                                  View Topic Notes →
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
