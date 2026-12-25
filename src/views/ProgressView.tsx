import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Clock, Flame, Headphones, Loader2, Mic, Moon, Sun, Trophy, Wand2 } from 'lucide-react';
import { type CEFRLevel, type EnglishAccent, type SessionDuration, type UserState } from '../types';
import { BADGE_DEFINITIONS } from '../data/plan';
import { generateWeeklyReport } from '../lib/api';
import { getSkillDelta } from '../lib/coach';
import { ProgressRing } from '../components/ProgressRing';

interface ProgressViewProps {
  state: UserState;
  onUpdateProfile: (patch: Partial<Pick<UserState, 'name' | 'dailyGoalMinutes' | 'preferredAccent' | 'targetLevel'>>) => void;
  onToggleTheme: () => void;
  onResetProgress: () => void;
}

export function ProgressView({ state, onUpdateProfile, onToggleTheme, onResetProgress }: ProgressViewProps) {
  const [weeklyReport, setWeeklyReport] = useState<{
    headline: string;
    whatImproved: string;
    biggestWeaknesses: string;
    repeatingMistakes: string[];
    masteredExpressions: string[];
    fluencyVerdict: string;
    nextWeekFocus: string;
  } | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const overallScore = Math.round(
    (state.skills.speaking + state.skills.listening + state.skills.vocabulary + state.skills.grammar) / 4
  );
  const masteredCount = state.vocab.filter((v) => v.mastered).length;

  const skillPairs = [
    { name: 'Speaking', score: state.skills.speaking, color: '#8067F8', bg: 'bg-[#EFEDFF] dark:bg-[#231F4D]' },
    { name: 'Listening', score: state.skills.listening, color: '#4567F5', bg: 'bg-[#EBF0FF] dark:bg-[#172554]' },
    { name: 'Vocabulary', score: state.skills.vocabulary, color: '#7BB61E', bg: 'bg-[#F0FBD4] dark:bg-[#233217]' },
    { name: 'Grammar', score: state.skills.grammar, color: '#FF8A75', bg: 'bg-[#FFF1EE] dark:bg-[#3A1F24]' },
  ];
  const strongest = [...skillPairs].sort((a, b) => b.score - a.score)[0];
  const weakest = [...skillPairs].sort((a, b) => a.score - b.score)[0];
  const speakingDelta = getSkillDelta(state, 'speaking');
  const listeningDelta = getSkillDelta(state, 'listening');
  const isDark = state.theme === 'dark';

  const tooltipStyle = {
    borderRadius: 14,
    border: isDark ? '1px solid rgba(255,255,255,0.1)' : 'none',
    backgroundColor: isDark ? '#151B35' : '#FFFFFF',
    color: isDark ? '#FFFFFF' : '#151B35',
    boxShadow: '0 10px 30px rgba(21,27,53,0.16)',
    fontSize: 12,
  };

  const handleGenerateReport = async () => {
    setIsLoadingReport(true);
    setReportError(null);
    try {
      const res = await generateWeeklyReport({
        currentLevel: state.currentLevel,
        targetLevel: state.targetLevel,
        skills: state.skills,
        streakDays: state.streakDays,
        weeklyMinutes: state.weeklyMinutes,
        totalMinutes: state.totalMinutes,
        conversationsCount: state.conversationsCount,
        masteredExpressions: state.vocab.filter((v) => v.mastered).map((v) => v.expression),
        recurringMistakes: state.recurringMistakes.map((m) => `${m.pattern}: "${m.exampleBad}" -> "${m.exampleBetter}"`),
        recentHistory: state.history.slice(0, 6).map((h) => `${h.type}: ${h.title} (${h.score ?? 'done'})`),
      });
      setWeeklyReport(res);
    } catch (e) {
      setReportError((e as Error).message);
    } finally {
      setIsLoadingReport(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-up min-w-0">
      {/* Header Hero — CEFR clearly separated from numeric performance index */}
      <section className="rounded-[24px] sm:rounded-[28px] bg-gradient-to-br from-[#151B35] via-[#262152] to-[#4A2F63] text-white p-5 sm:p-7 shadow-hero flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4 sm:gap-5">
          <div className="flex flex-col items-center gap-1 shrink-0">
            <ProgressRing
              value={overallScore}
              size={78}
              stroke={6.5}
              tone="coral"
              label={`${overallScore}`}
              sublabel="avg"
              labelClassName="text-white text-xl"
              trackClassName="text-white/15"
            />
            <span className="text-[10px] font-medium text-indigo-200/80">Perf. index</span>
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-[#C7F36B]">Estimated current level (orientative)</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
              {state.currentLevel} → {state.targetLevel}
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100/85 tabular-nums">
              {state.totalMinutes}m total · {state.weeklyMinutes}m this week · {state.xp} XP
            </p>
          </div>
        </div>

        <button
          onClick={handleGenerateReport}
          disabled={isLoadingReport}
          className="min-h-[46px] px-6 rounded-2xl bg-[#FF8A75] hover:bg-[#FF9C8A] text-[#151B35] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer btn-press disabled:opacity-60 shrink-0"
        >
          {isLoadingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
          Weekly AI report
        </button>
      </section>

      {reportError && (
        <div className="rounded-2xl border border-[#FF8A75]/40 bg-[#FFF1EE] dark:bg-[#3A1F24] px-4 py-3 text-xs text-[#B73E2B] dark:text-[#FFAD9F]">
          {reportError}
        </div>
      )}

      {weeklyReport && (
        <section className="rounded-3xl bg-white dark:bg-[#141A33] border border-[#8067F8]/40 p-6 shadow-card space-y-4 animate-fade-up">
          <div>
            <p className="text-xs font-bold text-[#6A4DF2] dark:text-[#B5A4FF]">Weekly performance report</p>
            <h2 className="mt-1 font-display text-xl font-bold text-[#151B35] dark:text-white">
              {weeklyReport.headline}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="rounded-2xl bg-[#F0FBD4]/50 dark:bg-[#233217] p-4">
              <p className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B] mb-1">What improved</p>
              <p className="text-xs sm:text-sm text-[#151B35] dark:text-slate-100">{weeklyReport.whatImproved}</p>
            </div>
            <div className="rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] p-4">
              <p className="text-xs font-bold text-[#D94D38] dark:text-[#FF9E8D] mb-1">Focus weaknesses</p>
              <p className="text-xs sm:text-sm text-[#151B35] dark:text-slate-100">{weeklyReport.biggestWeaknesses}</p>
            </div>
            <div className="rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D] p-4">
              <p className="text-xs font-bold text-[#5A3FE0] dark:text-[#C5B9FF] mb-1">Fluency trajectory</p>
              <p className="text-xs sm:text-sm text-[#151B35] dark:text-slate-100">{weeklyReport.fluencyVerdict}</p>
            </div>
            <div className="rounded-2xl bg-[#EBF0FF] dark:bg-[#172554] p-4">
              <p className="text-xs font-bold text-[#2E4FD4] dark:text-[#9CB3FF] mb-1">Next week’s plan</p>
              <p className="text-xs sm:text-sm font-semibold text-[#151B35] dark:text-white">{weeklyReport.nextWeekFocus}</p>
            </div>
          </div>
        </section>
      )}

      {/* Strongest vs Weakest Highlights + Streak */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-[#F0FBD4] dark:bg-[#233217] p-5 shadow-card space-y-1">
          <p className="text-xs font-bold text-[#3B6200] dark:text-[#C7F36B]">Strongest skill</p>
          <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white">{strongest.name}</p>
          <p className="text-xs font-mono text-[#3B6200] dark:text-[#C7F36B] tabular-nums">{strongest.score}/100</p>
        </div>

        <div className="rounded-3xl bg-[#EFEDFF] dark:bg-[#231F4D] p-5 shadow-card space-y-1">
          <p className="text-xs font-bold text-[#5A3FE0] dark:text-[#C5B9FF]">Priority to boost</p>
          <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white">{weakest.name}</p>
          <p className="text-xs font-mono text-[#5A3FE0] dark:text-[#C5B9FF] tabular-nums">{weakest.score}/100</p>
        </div>

        <div className="rounded-3xl bg-[#FFF1EE] dark:bg-[#3A1F24] p-5 shadow-card flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#D94D38] dark:text-[#FF9E8D]">Active streak</p>
            <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white tabular-nums">
              {state.streakDays} {state.streakDays === 1 ? 'day' : 'days'}
            </p>
            <p className="text-xs text-[#C44432] dark:text-[#FFAD9F] tabular-nums">{masteredCount} mastered</p>
          </div>
          <Flame className={`w-10 h-10 text-[#FF8A75] fill-[#FF8A75] ${state.streakDays >= 3 ? 'animate-streak-pulse' : ''}`} />
        </div>
      </div>

      {/* Speaking vs Listening Comparison */}
      <section className="rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">
            Speaking vs Listening breakdown
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Gap: {Math.abs(state.skills.listening - state.skills.speaking)} pts
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#EFEDFF] dark:bg-[#231F4D] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#5A3FE0] dark:text-[#C5B9FF]">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="w-4 h-4" /> Speaking
              </span>
              <span className="font-mono tabular-nums">
                {state.skills.speaking}/100
                {speakingDelta !== null && speakingDelta !== 0 && (
                  <span className={`ml-1.5 ${speakingDelta > 0 ? 'text-[#2F9E44] dark:text-[#C7F36B]' : 'text-[#D94D38]'}`}>
                    {speakingDelta > 0 ? `+${speakingDelta}` : speakingDelta}
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/60 dark:bg-white/10 overflow-hidden">
              <div className="h-full rounded-full bg-[#8067F8] transition-all duration-700" style={{ width: `${state.skills.speaking}%` }} />
            </div>
            <p className="text-[11px] text-[#4C34C2] dark:text-[#D1C7FF]">
              {state.conversationsCount} recorded/analyzed speaking sessions
            </p>
          </div>

          <div className="rounded-2xl bg-[#EBF0FF] dark:bg-[#172554] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#2E4FD4] dark:text-[#9CB3FF]">
              <span className="inline-flex items-center gap-1.5">
                <Headphones className="w-4 h-4" /> Listening
              </span>
              <span className="font-mono tabular-nums">
                {state.skills.listening}/100
                {listeningDelta !== null && listeningDelta !== 0 && (
                  <span className={`ml-1.5 ${listeningDelta > 0 ? 'text-[#2F9E44] dark:text-[#C7F36B]' : 'text-[#D94D38]'}`}>
                    {listeningDelta > 0 ? `+${listeningDelta}` : listeningDelta}
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/60 dark:bg-white/10 overflow-hidden">
              <div className="h-full rounded-full bg-[#4567F5] transition-all duration-700" style={{ width: `${state.skills.listening}%` }} />
            </div>
            <p className="text-[11px] text-[#2642B5] dark:text-[#B9CAFF]">
              {state.completedListeningIds.length} authentic listening exercises completed
            </p>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-6 shadow-card">
          <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white mb-4">
            Skill growth trajectory
          </h2>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={state.weeklySnapshots} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="violetArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8067F8" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#8067F8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="blueArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4567F5" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#4567F5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[55, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="speaking" name="Speaking" stroke="#8067F8" strokeWidth={3} fill="url(#violetArea)" />
                <Area type="monotone" dataKey="listening" name="Listening" stroke="#4567F5" strokeWidth={2.5} fill="url(#blueArea)" />
                <Area type="monotone" dataKey="vocabulary" name="Vocabulary" stroke="#82C91E" strokeWidth={2} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 sm:p-6 shadow-card">
          <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white mb-4">
            Weekly learning minutes
          </h2>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={state.weeklySnapshots} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="minutes" name="Minutes" fill="#4567F5" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity & Previous Results */}
      <section className="rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#4567F5]" />
            <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">
              Recent activity & previous results
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {state.history.length} saved
          </span>
        </div>

        {state.history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No completed sessions recorded yet. Finish any activity to build your history.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/8">
            {state.history.slice(0, 6).map((item) => {
              const dateLabel = new Date(item.date).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              });
              const toneBadge =
                item.skill === 'Speaking'
                  ? 'bg-[#EFEDFF] text-[#5A3FE0] dark:bg-[#231F4D] dark:text-[#C5B9FF]'
                  : item.skill === 'Listening'
                  ? 'bg-[#EBF0FF] text-[#2E4FD4] dark:bg-[#172554] dark:text-[#9CB3FF]'
                  : item.skill === 'Grammar'
                  ? 'bg-[#FFF1EE] text-[#C94834] dark:bg-[#3A1F24] dark:text-[#FF9E8D]'
                  : 'bg-[#F0FBD4] text-[#2E4F00] dark:bg-[#233217] dark:text-[#C7F36B]';
              return (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-[#151B35] dark:text-white truncate">
                      {item.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className={`font-bold px-1.5 py-0.5 rounded-md text-[10px] ${toneBadge}`}>
                        {item.skill}
                      </span>
                      <span>{dateLabel}</span>
                      <span className="font-mono tabular-nums">{item.minutes}m</span>
                    </div>
                  </div>
                  {item.score !== undefined && (
                    <span className="font-mono text-sm font-bold text-[#151B35] dark:text-white shrink-0 tabular-nums">
                      {item.score}/100
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Achievements + Recurring Mistakes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-6 shadow-card space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#FF8A75]" />
            <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">Personal achievements</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BADGE_DEFINITIONS.map((b) => {
              const unlocked = state.unlockedBadges.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={`rounded-2xl p-4 flex items-start gap-3 ${
                    unlocked
                      ? 'bg-[#EFEDFF] dark:bg-[#231F4D]'
                      : 'bg-[#F7F8FC] dark:bg-[#0F152B] opacity-70'
                  }`}
                >
                  <Award
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      unlocked ? 'text-[#8067F8]' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-bold text-[#151B35] dark:text-white">{b.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{b.criteria}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-6 shadow-card space-y-4">
          <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">Recurring mistakes to fix</h2>
          <div className="space-y-3">
            {state.recurringMistakes.map((rm) => (
              <div key={rm.id} className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0F152B] p-4 space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-[#151B35] dark:text-white">{rm.pattern}</span>
                  <span className="font-mono text-[#E15A44] dark:text-[#FF8A75] tabular-nums">{rm.count}x</span>
                </div>
                <p className="text-xs text-slate-500 line-through">“{rm.exampleBad}”</p>
                <p className="text-xs font-semibold text-[#3B6200] dark:text-[#C7F36B]">“{rm.exampleBetter}”</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Preferences */}
      <section className="rounded-3xl bg-white dark:bg-[#141A33] border border-slate-200/80 dark:border-white/8 p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#151B35] dark:text-white">Preferences & profile</h2>
          <button
            onClick={onToggleTheme}
            className="min-h-[38px] px-4 rounded-xl bg-[#EFEDFF] dark:bg-[#231F4D] text-xs font-bold text-[#5A3FE0] dark:text-[#C5B9FF] inline-flex items-center gap-2 cursor-pointer btn-press"
          >
            {state.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {state.theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">First name</label>
            <input
              type="text"
              value={state.name}
              onChange={(e) => onUpdateProfile({ name: e.target.value })}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Target level</label>
            <select
              value={state.targetLevel}
              onChange={(e) => onUpdateProfile({ targetLevel: e.target.value as CEFRLevel })}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white"
            >
              <option value="C1">C1 (Advanced)</option>
              <option value="C1+">C1+ (Upper Advanced)</option>
              <option value="C2">C2 (Mastery)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Daily goal</label>
            <select
              value={state.dailyGoalMinutes}
              onChange={(e) => onUpdateProfile({ dailyGoalMinutes: Number(e.target.value) as SessionDuration })}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white"
            >
              <option value={10}>10 min (Express)</option>
              <option value={15}>15 min (Standard)</option>
              <option value={20}>20 min (Deep practice)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Tutor accent</label>
            <select
              value={state.preferredAccent}
              onChange={(e) => onUpdateProfile({ preferredAccent: e.target.value as EnglishAccent })}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#F7F8FC] dark:bg-[#0F152B] text-sm text-[#151B35] dark:text-white"
            >
              {(['British English', 'American English', 'Australian English', 'Irish English', 'Scottish English'] as EnglishAccent[]).map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-white/8 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All learning history and SM-2 schedules save automatically in your browser.
          </p>
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#FF8A75] text-[#151B35] text-xs font-bold cursor-pointer"
              >
                Confirm reset
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="min-h-[36px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirmReset(true)} className="text-xs font-semibold text-slate-500 hover:text-[#D94D38] cursor-pointer">
              Reset local progress
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
