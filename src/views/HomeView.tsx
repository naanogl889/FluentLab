import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Headphones,
  Lock,
  Mic,
  Play,
  RotateCw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { type NavTab, type SessionDuration, type UserState } from '../types';
import { BADGE_DEFINITIONS, FOURTEEN_DAY_PLAN } from '../data/plan';
import { getAdaptiveSessionPlan } from '../lib/sm2';
import {
  type ActivityStatus,
  CEFR_ORDER,
  getCEFRProgressPct,
  getMonthlyMinutes,
  getPersonalizedCoachMessage,
  getSkillDelta,
  getTodayActivitySignals,
  getTopWeaknesses,
} from '../lib/coach';
import { ProgressRing } from '../components/ProgressRing';

const MISSION_ART = '/src/assets/images/fluent_mission_art_1798241536969.jpg';

interface HomeViewProps {
  state: UserState;
  onStartDailySession: () => void;
  onOpenDiagnostic: () => void;
  onChangeDuration: (m: SessionDuration) => void;
  onNavigate: (tab: NavTab, subMode?: string) => void;
}

interface PathNode {
  num: string;
  title: string;
  desc: string;
  duration: string;
  reward: string;
  icon: typeof Mic;
  iconBg: string;
  barColor: string;
  status: ActivityStatus;
  pct: number;
  action: () => void;
  disabled?: boolean;
}

const STATUS_META: Record<ActivityStatus, { label: string; badgeClass: string }> = {
  completed: {
    label: 'Done',
    badgeClass: 'bg-[#F0FBD4] text-[#2E4F00] dark:bg-[#233217] dark:text-[#C7F36B]',
  },
  in_progress: {
    label: 'In progress',
    badgeClass: 'bg-[#EBF0FF] text-[#2E4FD4] dark:bg-[#1E2A5C] dark:text-[#9CB3FF]',
  },
  not_started: {
    label: 'Not started',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-white/8 dark:text-slate-300',
  },
  locked: {
    label: 'Locked',
    badgeClass: 'bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-slate-500',
  },
};

export function HomeView({
  state,
  onStartDailySession,
  onOpenDiagnostic,
  onChangeDuration,
  onNavigate,
}: HomeViewProps) {
  const todayPlan = FOURTEEN_DAY_PLAN[state.currentDayIndex % FOURTEEN_DAY_PLAN.length];
  const allocation = getAdaptiveSessionPlan(state.dailyGoalMinutes, state.weakestSkill);
  const signals = getTodayActivitySignals(state, todayPlan);
  const coach = getPersonalizedCoachMessage(state, todayPlan);
  const weaknesses = getTopWeaknesses(state);
  const [expandedWeaknessId, setExpandedWeaknessId] = useState<string>(weaknesses[0]?.id || '');

  const weeklyGoalMin = state.dailyGoalMinutes * 5;
  const weeklyPct = Math.min(100, Math.round((state.weeklyMinutes / weeklyGoalMin) * 100));
  const monthlyMin = getMonthlyMinutes(state);

  const speakingDelta = getSkillDelta(state, 'speaking');
  const listeningDelta = getSkillDelta(state, 'listening');
  const cefrPct = getCEFRProgressPct(state.currentLevel);
  const currentCefrIdx = CEFR_ORDER.indexOf(state.currentLevel);
  const isDark = state.theme === 'dark';

  const alreadyRewardedToday = (state.rewardedKeys || []).includes(`daily:${todayPlan.day}`);

  const pathNodes: PathNode[] = [
    {
      num: '01',
      title: 'Quick Review',
      desc:
        signals.reviewedTodayCount > 0
          ? `${signals.reviewedTodayCount} recalled today · ${signals.dueVocabCount} due`
          : `Retrieve ${signals.dueVocabCount} priority expressions from memory`,
      duration: `${allocation.reviewMin}m`,
      reward: '+15 XP/card',
      icon: RotateCw,
      iconBg: 'bg-[#FF8A75]/15 text-[#D94D38] dark:bg-[#FF8A75]/20 dark:text-[#FF8A75]',
      barColor: 'bg-[#FF8A75]',
      status: signals.review.status,
      pct: signals.review.pct,
      action: () => onNavigate('learn'),
    },
    {
      num: '02',
      title: 'Listening',
      desc: 'Follow natural speed & connected speech across accents',
      duration: `${allocation.listeningMin}m`,
      reward: state.completedListeningIds.includes(todayPlan.listeningId) ? 'Completed' : '+45 XP',
      icon: Headphones,
      iconBg: 'bg-[#4567F5]/15 text-[#4567F5] dark:bg-[#4567F5]/25 dark:text-[#86A0FF]',
      barColor: 'bg-[#4567F5]',
      status: signals.listening.status,
      pct: signals.listening.pct,
      action: () => onNavigate('listen'),
    },
    {
      num: '03',
      title: 'Speaking',
      desc: 'Practise spontaneous answers with real AI voice feedback',
      duration: `${allocation.speakingMin}m`,
      reward: '+65 XP',
      icon: Mic,
      iconBg: 'bg-[#8067F8]/15 text-[#6948F5] dark:bg-[#8067F8]/25 dark:text-[#B5A4FF]',
      barColor: 'bg-[#8067F8]',
      status: signals.speaking.status,
      pct: signals.speaking.pct,
      action: () => onNavigate('speak', 'challenge'),
    },
    {
      num: '04',
      title: 'Vocabulary',
      desc: 'Build C1 collocations inside your own original sentences',
      duration: `${allocation.vocabMin}m`,
      reward: state.completedGrammarIds.includes(todayPlan.grammarId) ? 'Completed' : '+30 XP',
      icon: BookOpen,
      iconBg: 'bg-[#C7F36B]/45 text-[#2E4F00] dark:bg-[#C7F36B]/20 dark:text-[#C7F36B]',
      barColor: 'bg-[#82C91E]',
      status: signals.vocab.status,
      pct: signals.vocab.pct,
      action: () => onNavigate('learn'),
    },
    {
      num: '05',
      title: 'Daily Feedback',
      desc:
        signals.results.status === 'locked'
          ? 'Unlocks after starting any activity above'
          : 'Review results, errors to remember & tomorrow’s focus',
      duration: `${allocation.feedbackMin}m`,
      reward: 'Summary',
      icon: signals.results.status === 'locked' ? Lock : Award,
      iconBg:
        signals.results.status === 'locked'
          ? 'bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-slate-500'
          : 'bg-[#151B35]/10 text-[#151B35] dark:bg-white/10 dark:text-white',
      barColor: 'bg-[#4567F5]',
      status: signals.results.status,
      pct: signals.results.pct,
      action: () => onNavigate('progress'),
      disabled: signals.results.status === 'locked',
    },
  ];

  const completedStepsCount = pathNodes.filter((n) => n.status === 'completed').length;
  const nextActivityNum = pathNodes.find(
    (n) => n.status === 'in_progress' || n.status === 'not_started'
  )?.num;
  const pathProgressPct = Math.round(
    pathNodes.reduce((sum, n) => sum + (n.status === 'completed' ? 100 : n.pct), 0) / pathNodes.length
  );
  const railFillPct = Math.round((completedStepsCount / Math.max(1, pathNodes.length - 1)) * 100);

  const breakdownTotal =
    allocation.reviewMin +
    allocation.listeningMin +
    allocation.speakingMin +
    allocation.vocabMin +
    allocation.feedbackMin;

  const unlockedBadgesCount = state.unlockedBadges.length;
  const nextLockedBadge = BADGE_DEFINITIONS.find((b) => !state.unlockedBadges.includes(b.id));

  return (
    <div className="space-y-6 animate-fade-up min-w-0">
      {/* 1. HEADER & PERSONAL GREETING — clearly separating Plan Day vs Streak */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-[#151B35] dark:text-white leading-tight">
            Hey {state.name}, ready to practise?
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#151B35] dark:text-slate-200 tabular-nums">
              Plan day {todayPlan.day} of 14
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#D94D38] dark:text-[#FF9E8D] tabular-nums">
              <Flame
                className={`w-3.5 h-3.5 fill-[#FF8A75] text-[#FF8A75] ${
                  state.streakDays >= 3 ? 'animate-streak-pulse' : ''
                }`}
              />
              {state.streakDays}-day streak
            </span>
          </div>
        </div>

        <div
          className="flex items-center gap-0.5 p-1 rounded-xl bg-[#EFEDFF] dark:bg-[#192142] shrink-0"
          role="group"
          aria-label="Daily session duration"
        >
          {([10, 15, 20] as SessionDuration[]).map((m) => (
            <button
              key={m}
              onClick={() => onChangeDuration(m)}
              className={`min-h-[34px] px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer tabular-nums whitespace-nowrap btn-press ${
                state.dailyGoalMinutes === m
                  ? 'bg-white dark:bg-[#4567F5] text-[#151B35] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#151B35] dark:hover:text-white'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
      </div>

      {/* 2. DAILY MISSION HERO CARD — clear objective, breakdown & above-the-fold CTA */}
      <section className="relative overflow-hidden rounded-[24px] sm:rounded-[28px] bg-gradient-to-br from-[#151B35] via-[#1C244A] to-[#2B2763] text-white shadow-hero">
        <img
          src={MISSION_ART}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-20 sm:opacity-30 lg:opacity-40 pointer-events-none select-none"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#151B35]/96 via-[#151B35]/88 to-[#151B35]/55 pointer-events-none" />

        <div className="relative z-10 p-4 sm:p-6 space-y-3.5 sm:space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#C7F36B]">
                  <Zap className="w-3.5 h-3.5 fill-[#C7F36B] shrink-0" />
                  {signals.todayCompleted
                    ? 'Today’s mission complete'
                    : `Focus: ${todayPlan.focusSkill} · ${breakdownTotal} min`}
                </span>
                <span className="text-slate-300 font-medium tabular-nums">
                  {alreadyRewardedToday ? 'Replay mode' : '+120 XP reward'}
                </span>
              </div>

              <h2 className="font-display text-[21px] sm:text-3xl font-bold tracking-tight text-white leading-[1.18]">
                {todayPlan.title}
              </h2>

              <p className="text-[13px] sm:text-sm text-slate-200/90 leading-snug line-clamp-2 max-w-2xl">
                {todayPlan.focusNote}
              </p>
            </div>

            <div className="shrink-0 flex flex-col items-center gap-1">
              <div className="sm:hidden">
                <ProgressRing
                  value={pathProgressPct}
                  size={52}
                  stroke={5}
                  tone="lime"
                  label={`${pathProgressPct}%`}
                  labelClassName="text-white text-xs"
                  trackClassName="text-white/15"
                />
              </div>
              <div className="hidden sm:flex flex-col items-center gap-1 rounded-2xl bg-white/8 backdrop-blur-sm p-3.5 border border-white/10">
                <ProgressRing
                  value={pathProgressPct}
                  size={74}
                  stroke={6.5}
                  tone="lime"
                  label={`${pathProgressPct}%`}
                  labelClassName="text-white text-lg"
                  trackClassName="text-white/15"
                />
                <span className="text-[11px] font-medium text-slate-200 tabular-nums">
                  {completedStepsCount}/5 done
                </span>
              </div>
            </div>
          </div>

          {/* Exact 5-Activity Time Breakdown summing to 10 / 15 / 20 min */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            {[
              { label: `${allocation.reviewMin}m Review`, color: 'text-[#FF9E8D]' },
              { label: `${allocation.listeningMin}m Listening`, color: 'text-[#9CB3FF]' },
              { label: `${allocation.speakingMin}m Speaking`, color: 'text-[#C5B9FF]' },
              { label: `${allocation.vocabMin}m Vocab`, color: 'text-[#C7F36B]' },
              { label: `${allocation.feedbackMin}m Feedback`, color: 'text-slate-200' },
            ].map((item) => (
              <span
                key={item.label}
                className={`rounded-lg bg-white/10 px-2 py-1 tabular-nums whitespace-nowrap ${item.color}`}
              >
                {item.label}
              </span>
            ))}
          </div>

          {/* Primary Action — immediately accessible above fold on mobile */}
          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            <button
              onClick={onStartDailySession}
              className="flex-1 sm:flex-none min-h-[48px] px-6 py-2.5 rounded-2xl bg-[#C7F36B] hover:bg-[#D4F982] text-[#151B35] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-black/20 btn-press cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-[#151B35] shrink-0" />
              {signals.todayCompleted ? 'Replay session' : "Start today's session"}
            </button>
            <button
              onClick={onOpenDiagnostic}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/18 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 btn-press cursor-pointer whitespace-nowrap"
            >
              {state.diagnostic ? 'Retake level check' : 'Check level'}
            </button>
          </div>
        </div>
      </section>

      {/* 3. TODAY'S LEARNING PATH + LIVE VOICE QUICK ACTION */}
      <section className="space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#151B35] dark:text-white">
              Today’s learning path
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {allocation.note}
            </p>
          </div>
          <span className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] shrink-0 tabular-nums">
            {completedStepsCount}/5 done
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 relative space-y-2.5">
            <div
              className="absolute left-[33px] top-6 bottom-6 w-[2px] bg-slate-200/80 dark:bg-white/10 pointer-events-none overflow-hidden rounded-full"
              aria-hidden="true"
            >
              <div
                className="w-full bg-gradient-to-b from-[#94CA27] via-[#4567F5] to-[#8067F8] transition-all duration-700"
                style={{ height: `${Math.max(0, Math.min(100, railFillPct))}%` }}
              />
            </div>

            {pathNodes.map((node) => {
              const Icon = node.icon;
              const isNext = node.num === nextActivityNum;
              const isLocked = node.status === 'locked';
              const isDone = node.status === 'completed';
              const meta = STATUS_META[node.status];

              return (
                <button
                  key={node.num}
                  onClick={isLocked ? undefined : node.action}
                  disabled={isLocked}
                  aria-disabled={isLocked}
                  className={`relative w-full text-left rounded-2xl px-3.5 py-3 flex items-center gap-3 transition-all border ${
                    isLocked
                      ? 'bg-slate-50/90 dark:bg-[#10162B] border-slate-200/60 dark:border-white/5 opacity-75 cursor-not-allowed'
                      : isNext
                      ? 'bg-white dark:bg-[#171E3B] border-[#4567F5]/65 dark:border-[#86A0FF]/55 shadow-md shadow-[#4567F5]/10 card-lift cursor-pointer'
                      : 'bg-white dark:bg-[#141A33] border-slate-200/75 dark:border-white/8 shadow-card card-lift cursor-pointer'
                  } group`}
                >
                  <div
                    className={`relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${node.iconBg} ${
                      isNext ? 'ring-2 ring-[#4567F5]/30 ring-offset-2 ring-offset-white dark:ring-offset-[#171E3B]' : ''
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] sm:text-sm font-bold text-[#151B35] dark:text-white leading-snug">
                        <span className="font-mono text-[11px] font-semibold text-slate-400 mr-1">
                          {node.num}
                        </span>
                        {node.title}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        <span className="hidden sm:inline font-mono text-[10px] font-semibold text-[#5A8D00] dark:text-[#C7F36B] tabular-nums">
                          {node.reward}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {node.duration}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                      {node.desc}
                    </p>

                    <div className="flex items-center gap-2.5 pt-0.5">
                      <div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isDone ? 'bg-[#82C91E]' : node.barColor
                          }`}
                          style={{ width: `${node.pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
                        {node.pct}%
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap ${
                          isNext && node.status === 'not_started'
                            ? 'bg-[#4567F5]/12 text-[#2E4FD4] dark:bg-[#4567F5]/25 dark:text-[#9CB3FF]'
                            : meta.badgeClass
                        }`}
                      >
                        {isNext && node.status === 'not_started' ? 'Up next' : meta.label}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 pl-0.5">
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-[#2F9E44] dark:text-[#C7F36B]" />
                    ) : isLocked ? (
                      <Lock className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ArrowRight
                        className={`w-4 h-4 transition-transform ${
                          isNext
                            ? 'text-[#4567F5] dark:text-[#86A0FF] group-hover:translate-x-0.5'
                            : 'text-slate-400 group-hover:text-[#4567F5] group-hover:translate-x-0.5'
                        }`}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Voice Partner Secondary Quick Action */}
          <div className="lg:col-span-4 space-y-3">
            <button
              onClick={() => onNavigate('speak', 'conversation')}
              className="w-full text-left rounded-3xl bg-gradient-to-br from-[#8067F8] to-[#4567F5] text-white p-5 shadow-glow-violet card-lift cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                  Live voice partner
                </span>
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5 text-white" />
                </div>
              </div>
              <div>
                <p className="font-display text-lg font-bold leading-snug">
                  Start a 3-minute AI voice chat
                </p>
                <p className="mt-1 text-xs text-white/85 leading-relaxed">
                  Practise real back-and-forth speaking in {state.preferredAccent} with instant coaching at the end.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C7F36B]">
                Open Speaking Arena <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <div className="rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 shadow-card space-y-1.5">
              <p className="text-[11px] font-bold text-[#3B6200] dark:text-[#C7F36B]">
                Smart review queue
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                <strong className="text-[#151B35] dark:text-white tabular-nums">{signals.dueVocabCount}</strong> expressions prioritized by SM-2 ease & overdue age.
              </p>
              <button
                onClick={() => onNavigate('learn')}
                className="pt-1 text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                Start active recall <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. PERSONAL AI COACH — Real evidence-based private teacher insights */}
      <section className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#EFEDFF] dark:bg-[#231F4D] text-[#6A4DF2] dark:text-[#B5A4FF] flex items-center justify-center shrink-0">
              <Brain className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#151B35] dark:text-white leading-tight">
                Personal AI Coach
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Top {weaknesses.length} priorities from your stored history
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-[#EFEDFF] dark:bg-[#231F4D] text-[#5A3FE0] dark:text-[#C5B9FF] tabular-nums">
            {coach.badgeText}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {weaknesses.map((w, idx) => {
            const expanded = expandedWeaknessId === w.id;
            return (
              <div
                key={w.id}
                className={`rounded-2xl bg-white dark:bg-[#141A33] border p-4 shadow-card flex flex-col justify-between gap-3 transition-all ${
                  idx === 0
                    ? 'border-[#8067F8]/50 dark:border-[#8067F8]/45'
                    : 'border-slate-200/75 dark:border-white/8'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        idx === 0
                          ? 'bg-[#EFEDFF] text-[#5A3FE0] dark:bg-[#231F4D] dark:text-[#C5B9FF]'
                          : 'bg-[#FFF1EE] text-[#C94834] dark:bg-[#3A1F24] dark:text-[#FF9E8D]'
                      }`}
                    >
                      #{idx + 1} · {w.tag}
                    </span>
                    <button
                      onClick={() => setExpandedWeaknessId(expanded ? '' : w.id)}
                      className="md:hidden text-slate-400 hover:text-[#151B35] p-1 cursor-pointer"
                      aria-label={expanded ? 'Collapse details' : 'Expand details'}
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>

                  <h3 className="font-display text-sm sm:text-[15px] font-bold text-[#151B35] dark:text-white leading-snug">
                    {w.title}
                  </h3>

                  <div className={`${expanded ? 'block' : 'hidden md:block'} space-y-2 text-xs`}>
                    <p className="text-slate-600 dark:text-slate-300 leading-snug">
                      <strong className="text-[#151B35] dark:text-white">What we noticed:</strong>{' '}
                      {w.whatWeNoticed}
                    </p>
                    {w.realExample && (
                      <p className="rounded-xl bg-[#F7F8FC] dark:bg-[#0F152B] px-3 py-2 text-[11px] font-medium text-[#151B35] dark:text-slate-200 leading-snug">
                        {w.realExample}
                      </p>
                    )}
                    <p className="text-slate-500 dark:text-slate-400 leading-snug">
                      <strong className="text-slate-700 dark:text-slate-200">Why it happens:</strong>{' '}
                      {w.whyItHappens}
                    </p>
                    <p className="text-[#3B6200] dark:text-[#C7F36B] leading-snug">
                      <strong>How to fix:</strong> {w.howToImprove}
                    </p>
                  </div>

                  {!expanded && (
                    <p className="md:hidden text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {w.whatWeNoticed}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => onNavigate(w.targetTab, w.targetSubMode)}
                  className="w-full min-h-[38px] px-3.5 rounded-xl bg-[#F7F8FC] dark:bg-white/8 hover:bg-[#EFEDFF] dark:hover:bg-[#231F4D] text-[#151B35] dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer btn-press"
                >
                  {w.actionLabel} <ArrowRight className="w-3.5 h-3.5 text-[#8067F8]" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. PROGRESS SNAPSHOT — Distinct metric types, honest data */}
      <section className="space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#151B35] dark:text-white">
            Progress snapshot
          </h2>
          <button
            onClick={() => onNavigate('progress')}
            className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] hover:underline cursor-pointer"
          >
            Full analytics →
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* CEFR Estimate (separate from numeric index) */}
          <div className="rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 shadow-card flex flex-col justify-between gap-2.5">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Estimated CEFR level
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-[#151B35] dark:text-white leading-none">
                {state.currentLevel}
              </p>
              <p className="mt-1 text-[11px] font-medium text-[#6A4DF2] dark:text-[#B5A4FF]">
                Target: {state.targetLevel}
              </p>
            </div>
            <div className="space-y-1">
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4567F5] to-[#8067F8] transition-all duration-700"
                  style={{ width: `${cefrPct}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">Orientative, not certified</p>
            </div>
          </div>

          {/* Weekly & Monthly Learning Time */}
          <div className="rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 shadow-card flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Weekly goal
              </span>
              <ProgressRing
                value={weeklyPct}
                size={40}
                stroke={4.5}
                tone="blue"
                label={`${weeklyPct}%`}
                labelClassName="text-[10px] text-[#151B35] dark:text-white"
              />
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white tabular-nums leading-none">
                {state.weeklyMinutes}m
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                of {weeklyGoalMin}m · {monthlyMin}m/mo
              </p>
            </div>
          </div>

          {/* Streak */}
          <div className="rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] p-4 shadow-card flex flex-col justify-between gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#D94D38] dark:text-[#FF9E8D]">
                Study streak
              </span>
              <Flame
                className={`w-4 h-4 text-[#FF8A75] fill-[#FF8A75] ${
                  state.streakDays >= 3 ? 'animate-streak-pulse' : ''
                }`}
              />
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white tabular-nums leading-none">
                {state.streakDays} {state.streakDays === 1 ? 'day' : 'days'}
              </p>
              <p className="mt-1 text-[11px] text-[#B73E2B] dark:text-[#FFAD9F]">
                Consecutive days
              </p>
            </div>
          </div>

          {/* Total Time & XP */}
          <div className="rounded-2xl bg-[#F0FBD4] dark:bg-[#233217] p-4 shadow-card flex flex-col justify-between gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#3B6200] dark:text-[#C7F36B]">
                Total & XP
              </span>
              <Sparkles className="w-4 h-4 text-[#5A8D00] dark:text-[#C7F36B]" />
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white tabular-nums leading-none">
                {state.totalMinutes}m
              </p>
              <p className="mt-1 text-[11px] text-[#3B6200] dark:text-[#C7F36B] tabular-nums">
                {state.xp} XP accumulated
              </p>
            </div>
          </div>
        </div>

        {/* Speaking vs Listening Comparison + Compact Trend */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 shadow-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#151B35] dark:text-white">
                Performance indices (/100)
              </p>
              <span className="text-[10px] font-medium text-slate-400">Not CEFR scores</span>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => onNavigate('speak', 'conversation')}
                className="w-full text-left space-y-1 cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#5A3FE0] dark:text-[#C5B9FF]">
                    <Mic className="w-3.5 h-3.5" /> Speaking
                  </span>
                  <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">
                    {state.skills.speaking}/100
                    {speakingDelta !== null && speakingDelta !== 0 && (
                      <span
                        className={`ml-1.5 text-[10px] ${
                          speakingDelta > 0 ? 'text-[#2F9E44] dark:text-[#C7F36B]' : 'text-[#D94D38]'
                        }`}
                      >
                        {speakingDelta > 0 ? `+${speakingDelta}` : speakingDelta}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EFEDFF] dark:bg-[#231F4D] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#8067F8] transition-all duration-700"
                    style={{ width: `${state.skills.speaking}%` }}
                  />
                </div>
              </button>

              <button
                onClick={() => onNavigate('listen')}
                className="w-full text-left space-y-1 cursor-pointer group"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#2E4FD4] dark:text-[#9CB3FF]">
                    <Headphones className="w-3.5 h-3.5" /> Listening
                  </span>
                  <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">
                    {state.skills.listening}/100
                    {listeningDelta !== null && listeningDelta !== 0 && (
                      <span
                        className={`ml-1.5 text-[10px] ${
                          listeningDelta > 0 ? 'text-[#2F9E44] dark:text-[#C7F36B]' : 'text-[#D94D38]'
                        }`}
                      >
                        {listeningDelta > 0 ? `+${listeningDelta}` : listeningDelta}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EBF0FF] dark:bg-[#172554] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#4567F5] transition-all duration-700"
                    style={{ width: `${state.skills.listening}%` }}
                  />
                </div>
              </button>

              <div className="grid grid-cols-2 gap-2.5 pt-1 text-[11px]">
                <div className="rounded-xl bg-[#F7F8FC] dark:bg-[#0F152B] px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Vocab</span>
                  <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">
                    {state.skills.vocabulary}/100
                  </span>
                </div>
                <div className="rounded-xl bg-[#F7F8FC] dark:bg-[#0F152B] px-3 py-2 flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Grammar</span>
                  <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">
                    {state.skills.grammar}/100
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 shadow-card flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-xs font-bold text-[#151B35] dark:text-white">
                Weekly evolution (recorded history)
              </p>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[#6A4DF2] dark:text-[#C5B9FF]">
                  <span className="w-2 h-2 rounded-full bg-[#8067F8]" /> Speaking
                </span>
                <span className="inline-flex items-center gap-1 text-[#2E4FD4] dark:text-[#9CB3FF]">
                  <span className="w-2 h-2 rounded-full bg-[#4567F5]" /> Listening
                </span>
              </div>
            </div>

            {state.weeklySnapshots.length >= 2 ? (
              <div className="h-[132px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={state.weeklySnapshots}
                    margin={{ top: 6, right: 10, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={['dataMin - 4', 'dataMax + 4']}
                      tick={{ fontSize: 10, fill: '#94A3B8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: isDark ? '1px solid rgba(255,255,255,0.1)' : 'none',
                        backgroundColor: isDark ? '#151B35' : '#FFFFFF',
                        color: isDark ? '#FFFFFF' : '#151B35',
                        boxShadow: '0 8px 24px rgba(21,27,53,0.14)',
                        fontSize: 11,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="speaking"
                      name="Speaking"
                      stroke="#8067F8"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#8067F8' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="listening"
                      name="Listening"
                      stroke="#4567F5"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#4567F5' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[112px] flex items-center justify-center text-center rounded-xl bg-[#F7F8FC] dark:bg-[#0F152B] px-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Complete sessions across at least two weeks to plot your real trend.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. ADDITIONAL ACHIEVEMENTS & INSIGHTS */}
      <section className="rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] text-[#E15A44] dark:text-[#FF8A75] flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#151B35] dark:text-white tabular-nums">
              {unlockedBadgesCount} of {BADGE_DEFINITIONS.length} achievements unlocked
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
              {nextLockedBadge
                ? `Next milestone: ${nextLockedBadge.title} — ${nextLockedBadge.criteria}`
                : 'Every milestone unlocked so far — keep refining toward C2.'}
            </p>
          </div>
        </div>
        <button
          onClick={() => onNavigate('progress')}
          className="min-h-[40px] px-4 rounded-xl bg-[#EFEDFF] dark:bg-[#231F4D] text-[#5A3FE0] dark:text-[#C5B9FF] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 btn-press whitespace-nowrap"
        >
          View all badges <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
}
