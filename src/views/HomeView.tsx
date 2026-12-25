import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Flame,
  Headphones,
  Lock,
  Mic,
  Play,
  RotateCw,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { type NavTab, type SessionDuration, type UserState } from '../types';
import { FOURTEEN_DAY_PLAN } from '../data/plan';
import { getAdaptiveSessionPlan } from '../lib/sm2';
import {
  type ActivityStatus,
  CEFR_ORDER,
  getCEFRProgressPct,
  getPersonalizedCoachMessage,
  getSkillDelta,
  getTodayActivitySignals,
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

  const weeklyGoalMin = state.dailyGoalMinutes * 5;
  const weeklyPct = Math.min(100, Math.round((state.weeklyMinutes / weeklyGoalMin) * 100));

  const speakingDelta = getSkillDelta(state, 'speaking');
  const listeningDelta = getSkillDelta(state, 'listening');
  const cefrPct = getCEFRProgressPct(state.currentLevel);
  const currentCefrIdx = CEFR_ORDER.indexOf(state.currentLevel);
  const isDark = state.theme === 'dark';

  const pathNodes: PathNode[] = [
    {
      num: '01',
      title: 'Quick Review',
      desc:
        signals.reviewedTodayCount > 0
          ? `${signals.reviewedTodayCount} reviewed today · ${signals.dueVocabCount} due`
          : `${signals.dueVocabCount} expressions due for active recall`,
      duration: `${allocation.reviewMin}m`,
      icon: RotateCw,
      iconBg: 'bg-[#FF8A75]/15 text-[#D94D38] dark:bg-[#FF8A75]/20 dark:text-[#FF8A75]',
      barColor: 'bg-[#FF8A75]',
      status: signals.review.status,
      pct: signals.review.pct,
      action: () => onNavigate('learn'),
    },
    {
      num: '02',
      title: 'Listening Challenge',
      desc: 'Authentic speed & connected speech across native accents',
      duration: `${allocation.listeningMin}m`,
      icon: Headphones,
      iconBg: 'bg-[#4567F5]/15 text-[#4567F5] dark:bg-[#4567F5]/25 dark:text-[#86A0FF]',
      barColor: 'bg-[#4567F5]',
      status: signals.listening.status,
      pct: signals.listening.pct,
      action: () => onNavigate('listen'),
    },
    {
      num: '03',
      title: 'Speaking Arena',
      desc: 'Spontaneous opinion turn with real AI voice coaching',
      duration: `${allocation.speakingMin}m`,
      icon: Mic,
      iconBg: 'bg-[#8067F8]/15 text-[#6948F5] dark:bg-[#8067F8]/25 dark:text-[#B5A4FF]',
      barColor: 'bg-[#8067F8]',
      status: signals.speaking.status,
      pct: signals.speaking.pct,
      action: () => onNavigate('speak', 'challenge'),
    },
    {
      num: '04',
      title: 'Vocabulary Boost',
      desc: 'Use target C1 collocations in your own sentences',
      duration: `${allocation.vocabMin}m`,
      icon: BookOpen,
      iconBg: 'bg-[#C7F36B]/45 text-[#2E4F00] dark:bg-[#C7F36B]/20 dark:text-[#C7F36B]',
      barColor: 'bg-[#82C91E]',
      status: signals.vocab.status,
      pct: signals.vocab.pct,
      action: () => onNavigate('learn'),
    },
    {
      num: '05',
      title: 'Daily Results',
      desc:
        signals.results.status === 'locked'
          ? 'Unlocks after you start or finish any activity above'
          : 'Review scores, XP earned & focus for tomorrow',
      duration: `${allocation.feedbackMin}m`,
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

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-up min-w-0">
      {/* Compact Greeting + Duration Control */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-[#151B35] dark:text-white leading-tight">
            Hey {state.name}, ready?
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
            Day {todayPlan.day}/14 · {todayPlan.theme}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#151B35] dark:text-white mr-1">
            <Flame
              className={`w-4 h-4 text-[#FF8A75] fill-[#FF8A75] ${
                state.streakDays >= 3 ? 'animate-streak-pulse' : ''
              }`}
            />
            <span className="tabular-nums">{state.streakDays}d</span>
          </div>
          <div
            className="flex items-center gap-0.5 p-1 rounded-xl bg-[#EFEDFF] dark:bg-[#192142]"
            role="group"
            aria-label="Daily session duration"
          >
            {([10, 15, 20] as SessionDuration[]).map((m) => (
              <button
                key={m}
                onClick={() => onChangeDuration(m)}
                className={`min-h-[32px] px-2.5 sm:px-3 text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer tabular-nums whitespace-nowrap btn-press ${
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
      </div>

      {/* HERO CARD — COMPACT, ABOVE-THE-FOLD DAILY MISSION */}
      <section className="relative overflow-hidden rounded-[24px] sm:rounded-[28px] bg-gradient-to-br from-[#151B35] via-[#1C244A] to-[#2B2763] text-white shadow-hero">
        {/* Subtle decorative artwork */}
        <img
          src={MISSION_ART}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-25 sm:opacity-35 lg:opacity-45 pointer-events-none select-none"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#151B35]/96 via-[#151B35]/88 to-[#151B35]/50 pointer-events-none" />

        <div className="relative z-10 p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4">
          {/* Top row: eyebrow + circular progress (visible on mobile too) */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#C7F36B]">
                <Zap className="w-3.5 h-3.5 fill-[#C7F36B] shrink-0" />
                <span className="tabular-nums">
                  {signals.todayCompleted
                    ? 'Mission complete'
                    : `Daily mission · ${allocation.total} min`}
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white leading-[1.15]">
                {signals.todayCompleted ? 'Well done today' : todayPlan.title}
              </h2>

              <p className="text-[13px] sm:text-sm text-slate-200/90 leading-snug line-clamp-2 max-w-xl">
                {coach.heroSummary}
              </p>
            </div>

            {/* Responsive progress ring */}
            <div className="shrink-0 flex flex-col items-center gap-1">
              <div className="sm:hidden">
                <ProgressRing
                  value={pathProgressPct}
                  size={54}
                  stroke={5}
                  tone="lime"
                  label={`${pathProgressPct}%`}
                  labelClassName="text-white text-xs"
                  trackClassName="text-white/15"
                />
              </div>
              <div className="hidden sm:flex flex-col items-center gap-1.5 rounded-2xl bg-white/8 backdrop-blur-sm p-3.5 border border-white/10">
                <ProgressRing
                  value={pathProgressPct}
                  size={76}
                  stroke={7}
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

          {/* Crisp single-row daily objectives */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-slate-100 tabular-nums">
              <Headphones className="w-3.5 h-3.5 text-[#86A0FF]" />
              {allocation.listeningMin}m Listen
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-slate-100 tabular-nums">
              <Mic className="w-3.5 h-3.5 text-[#C5B9FF]" />
              {allocation.speakingMin}m Speak
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 text-[#C7F36B] tabular-nums">
              <Sparkles className="w-3.5 h-3.5" />
              +120 XP
            </span>
          </div>

          {/* Prominent Primary CTA — visible above fold on mobile */}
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
              {state.diagnostic ? 'Level check' : 'Check level'}
            </button>
          </div>
        </div>
      </section>

      {/* SECONDARY QUICK ACTION: LIVE VOICE PARTNER (moved out of Progress Snapshot) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
        <button
          onClick={() => onNavigate('speak', 'conversation')}
          className="md:col-span-5 text-left rounded-2xl bg-gradient-to-r from-[#8067F8] to-[#4567F5] text-white px-4 py-3.5 shadow-glow-violet card-lift flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-white/85">Live voice partner</p>
            <p className="font-display text-sm sm:text-base font-bold leading-snug">
              Start a 3-min AI chat
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5 text-white" />
          </div>
        </button>

        {/* Personal Coach Insight (grounded in real stored history) */}
        <div className="md:col-span-7 rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 px-4 py-3.5 shadow-card flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EFEDFF] dark:bg-[#231F4D] text-[#6A4DF2] dark:text-[#B5A4FF] flex items-center justify-center shrink-0 mt-0.5">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold text-[#6A4DF2] dark:text-[#B5A4FF]">Personal coach</p>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F7F8FC] dark:bg-white/8 text-slate-600 dark:text-slate-300 tabular-nums">
                {coach.badgeText}
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-snug">
              {coach.coachNote}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Compact Learning Path + Real Progress Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Daily Learning Path */}
        <section className="lg:col-span-7 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#151B35] dark:text-white">
              Today’s learning path
            </h2>
            <span className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] tabular-nums">
              {completedStepsCount}/5 completed
            </span>
          </div>

          <div className="relative space-y-2.5">
            {/* Vertical connecting track with live progress fill */}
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
                      <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0 pt-0.5">
                        {node.duration}
                      </span>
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
        </section>

        {/* Right Column: Refined, Data-Consistent Progress Snapshot */}
        <section className="lg:col-span-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#151B35] dark:text-white">
              Progress snapshot
            </h2>
            <button
              onClick={() => onNavigate('progress')}
              className="text-xs font-bold text-[#4567F5] dark:text-[#86A0FF] hover:underline cursor-pointer"
            >
              Full analytics
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* CEFR Level Card — separated cleanly from numeric performance index */}
            <div className="rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-3.5 sm:p-4 shadow-card flex flex-col justify-between gap-2.5">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Estimated level
                </p>
                <p className="mt-1 font-display text-2xl sm:text-[26px] font-bold text-[#151B35] dark:text-white leading-none">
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
                <div className="flex justify-between text-[9px] font-mono text-slate-400">
                  {CEFR_ORDER.map((lvl, idx) => (
                    <span
                      key={lvl}
                      className={
                        idx === currentCefrIdx
                          ? 'text-[#6A4DF2] dark:text-[#C5B9FF] font-bold'
                          : ''
                      }
                    >
                      {lvl}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Weekly Goal Ring */}
            <div className="rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-3.5 sm:p-4 shadow-card flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Weekly goal
                </span>
                <ProgressRing
                  value={weeklyPct}
                  size={42}
                  stroke={4.5}
                  tone="blue"
                  label={`${weeklyPct}%`}
                  labelClassName="text-[11px] text-[#151B35] dark:text-white"
                />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-[#151B35] dark:text-white tabular-nums leading-none">
                  {state.weeklyMinutes}m
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  of {weeklyGoalMin}m this week
                </p>
              </div>
            </div>

            {/* Speaking vs Listening Direct Comparison */}
            <div className="col-span-2 rounded-2xl bg-white dark:bg-[#141A33] border border-slate-200/75 dark:border-white/8 p-4 shadow-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#151B35] dark:text-white">
                  Speaking vs Listening
                </p>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Performance index /100
                </span>
              </div>

              <div className="space-y-2.5">
                <button
                  onClick={() => onNavigate('speak', 'conversation')}
                  className="w-full text-left space-y-1 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#5A3FE0] dark:text-[#C5B9FF]">
                      <Mic className="w-3.5 h-3.5" />
                      Speaking
                    </span>
                    <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">
                      {state.skills.speaking}/100
                      {speakingDelta !== null && speakingDelta !== 0 && (
                        <span
                          className={`ml-1.5 text-[10px] font-bold ${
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
                      className="h-full rounded-full bg-[#8067F8] transition-all duration-700 group-hover:brightness-110"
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
                      <Headphones className="w-3.5 h-3.5" />
                      Listening
                    </span>
                    <span className="font-mono font-bold text-[#151B35] dark:text-white tabular-nums">
                      {state.skills.listening}/100
                      {listeningDelta !== null && listeningDelta !== 0 && (
                        <span
                          className={`ml-1.5 text-[10px] font-bold ${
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
                      className="h-full rounded-full bg-[#4567F5] transition-all duration-700 group-hover:brightness-110"
                      style={{ width: `${state.skills.listening}%` }}
                    />
                  </div>
                </button>
              </div>

              {/* Compact Weekly Trend Chart (from real stored snapshots) */}
              {state.weeklySnapshots.length >= 2 && (
                <div className="pt-2 border-t border-slate-100 dark:border-white/8">
                  <p className="text-[10px] font-semibold text-slate-400 mb-1">
                    Weekly evolution (stored history)
                  </p>
                  <div className="h-[108px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={state.weeklySnapshots}
                        margin={{ top: 6, right: 8, left: -26, bottom: 0 }}
                      >
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10, fill: '#94A3B8' }}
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
                          dot={{ r: 3, fill: '#8067F8' }}
                          activeDot={{ r: 4.5 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="listening"
                          name="Listening"
                          stroke="#4567F5"
                          strokeWidth={2.5}
                          dot={{ r: 3, fill: '#4567F5' }}
                          activeDot={{ r: 4.5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>

            {/* Daily Streak */}
            <div className="rounded-2xl bg-[#FFF1EE] dark:bg-[#3A1F24] p-3.5 sm:p-4 shadow-card space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#D94D38] dark:text-[#FF9E8D]">Streak</span>
                <Flame
                  className={`w-4 h-4 text-[#FF8A75] fill-[#FF8A75] ${
                    state.streakDays >= 3 ? 'animate-streak-pulse' : ''
                  }`}
                />
              </div>
              <p className="font-display text-xl sm:text-2xl font-bold text-[#151B35] dark:text-white tabular-nums">
                {state.streakDays} {state.streakDays === 1 ? 'day' : 'days'}
              </p>
              <p className="text-[11px] text-[#B73E2B] dark:text-[#FFAD9F]">
                {state.streakDays >= 3 ? 'Active streak' : 'Keep going'}
              </p>
            </div>

            {/* Total Learning Time */}
            <div className="rounded-2xl bg-[#F0FBD4] dark:bg-[#233217] p-3.5 sm:p-4 shadow-card space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#3B6200] dark:text-[#C7F36B]">Total time</span>
                <Sparkles className="w-4 h-4 text-[#5A8D00] dark:text-[#C7F36B]" />
              </div>
              <p className="font-display text-xl sm:text-2xl font-bold text-[#151B35] dark:text-white tabular-nums">
                {state.totalMinutes}m
              </p>
              <p className="text-[11px] text-[#3B6200] dark:text-[#C7F36B] tabular-nums">
                {state.xp} XP total
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
