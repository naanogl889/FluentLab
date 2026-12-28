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
import { BlurIn, CountUp, Eyebrow, Marquee, Reveal, RotatingWord } from '../components/design';
import { CoachOrb, MissionRing, playUiTone, type CoachState } from '../components/coach';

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
  const [coachTap, setCoachTap] = useState(0);
  const [coachState, setCoachState] = useState<CoachState>('idle');
  const [ritualStep, setRitualStep] = useState(0);
  const [phraseFlipped, setPhraseFlipped] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number>(todayPlan.day);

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

  const now = new Date();
  const greeting = now.getHours() < 7 ? 'Up early' : now.getHours() < 13 ? 'Good morning' : now.getHours() < 21 ? 'Good afternoon' : 'Good evening';
  const dateLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const todayKey = now.toISOString().slice(0, 10);
  const todayMinutes = state.history.filter((h) => h.date.slice(0, 10) === todayKey).reduce((sum, h) => sum + h.minutes, 0);
  const skillAvg = Math.round((state.skills.speaking + state.skills.listening + state.skills.vocabulary + state.skills.grammar) / 4);
  const nextThreshold = skillAvg >= 90 ? null : skillAvg >= 85 ? { level: 'C2', at: 90 } : skillAvg >= 78 ? { level: 'C1+', at: 85 } : skillAvg >= 70 ? { level: 'C1', at: 78 } : { level: 'B2+', at: 70 };
  const dueVocab = state.vocab.filter((v) => new Date(v.dueDate).getTime() <= Date.now());
  const phraseOfDay = dueVocab[0] || state.vocab[now.getDate() % Math.max(1, state.vocab.length)];
  const coachMessages = [
    state.personalFocusText,
    `Your next leap is ${state.weakestSkill}: it sits at ${state.skills[state.weakestSkill.toLowerCase() as 'speaking'|'listening'|'vocabulary'|'grammar']}. Fifteen focused minutes move it more than an hour of grammar drills.`,
    nextThreshold ? `You are ${nextThreshold.at - skillAvg} points of average from ${nextThreshold.level}. Today's mission is built to close exactly that gap.` : 'You are at the top band. Now it is about sounding effortless.',
    phraseOfDay ? `Phrase of the day: “${phraseOfDay.expression}”. Flip the card below and say it out loud once.` : 'Say one sentence out loud before you start. Your voice warms up faster than your brain.',
  ];
  const tapCoach = () => {
    playUiTone('tap');
    setCoachTap((n) => n + 1);
    setCoachState('speaking');
    window.setTimeout(() => setCoachState('idle'), 1600);
  };
  const selectedPlan = FOURTEEN_DAY_PLAN.find((d) => d.day === selectedDay) || todayPlan;
  const selectedStatus = state.completedDays.includes(selectedDay) ? 'completed' : selectedDay === todayPlan.day ? 'current' : selectedDay < todayPlan.day ? 'open' : 'locked';

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    const mins = state.history
      .filter((h) => h.date.slice(0, 10) === key)
      .reduce((sum, h) => sum + h.minutes, 0);
    return {
      label: d.toLocaleDateString('en-GB', { weekday: 'narrow' }),
      mins,
      isToday: i === 6,
    };
  });
  const weekMax = Math.max(10, ...weekDays.map((d) => d.mins));

  const unlockedBadgesCount = state.unlockedBadges.length;
  const nextLockedBadge = BADGE_DEFINITIONS.find((b) => !state.unlockedBadges.includes(b.id));

  return (
    <div className="space-y-8 animate-fade-up min-w-0">
      {/* V3 MISSION STAGE — immersive daily ritual with a living coach */}
      <section className="relative overflow-hidden rounded-[30px] bg-[#10152B] text-white shadow-hero">
        <div className="aurora-blob h-72 w-72 bg-[#8067F8]/45 -top-24 right-[8%]" aria-hidden="true" />
        <div className="aurora-blob h-64 w-64 bg-[#4567F5]/40 bottom-[-90px] left-[4%]" style={{ animationDelay: '-4s' }} aria-hidden="true" />
        <div className="aurora-blob h-40 w-40 bg-[#C7F36B]/25 top-[38%] right-[38%]" style={{ animationDelay: '-7s' }} aria-hidden="true" />
        <div className="absolute inset-0 dot-grid opacity-45 pointer-events-none" aria-hidden="true" />
        <span className="pointer-events-none absolute -bottom-7 left-2 font-display text-[120px] sm:text-[170px] font-extrabold leading-none text-outline-lime opacity-60 select-none" aria-hidden="true">
          DAY {String(todayPlan.day).padStart(2, '0')}
        </span>

        <div className="relative z-10 p-5 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-[#C7F36B]">
              {dateLabel} · Mission {String(todayPlan.day).padStart(2, '0')} of 14 · {todayPlan.theme}
            </p>
            <div className="flex items-center gap-0.5 p-1 rounded-full bg-white/10 border border-white/10 shrink-0" role="group" aria-label="Daily session duration">
              {([10, 15, 20] as SessionDuration[]).map((m) => (
                <button key={m} onClick={() => onChangeDuration(m)}
                  className={`min-h-[32px] px-3 text-[11px] font-bold rounded-full transition-all cursor-pointer tabular-nums btn-press ${state.dailyGoalMinutes === m ? 'bg-[#C7F36B] text-[#151B35]' : 'text-slate-200 hover:text-white'}`}>
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 min-w-0">
              <h1 className="font-display font-extrabold tracking-[-0.02em] leading-[0.98] text-[40px] sm:text-6xl lg:text-[68px]">
                <BlurIn>
                  {greeting}, {state.name}.
                  <br />
                  Speak with <RotatingWord words={['confidence.', 'fluency.', 'precision.', 'ease.']} />
                </BlurIn>
              </h1>
              <p className="mt-4 max-w-xl text-[15px] sm:text-base text-slate-200 leading-relaxed">
                <strong className="text-white font-semibold">Today: {todayPlan.title}.</strong> {todayPlan.focusNote}
              </p>

              <div className="mt-6 flex items-start gap-3 max-w-xl">
                <div className="lg:hidden shrink-0 -mt-1"><CoachOrb state={coachState} size={64} onClick={tapCoach} /></div>
                <div className="relative flex-1 rounded-2xl rounded-tl-md bg-white/9 border border-white/12 px-4 py-3 backdrop-blur">
                  <p key={coachTap} className="animate-word-in text-sm leading-relaxed text-slate-100">
                    {coachMessages[coachTap % coachMessages.length]}
                  </p>
                  <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-[#C7F36B]">Your coach · tap the orb</p>
                </div>
              </div>

              <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
                <button onClick={() => { playUiTone('tap'); onStartDailySession(); }}
                  className="cta-primary min-h-[58px] px-8 rounded-full bg-[#C7F36B] hover:bg-[#D4F982] text-[#151B35] text-base font-extrabold inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap shadow-[0_18px_36px_-12px_rgba(199,243,107,.65)]">
                  <Play className="w-5 h-5 fill-[#151B35] shrink-0" />
                  {signals.todayCompleted ? 'Replay today’s mission' : 'Start today’s mission'}
                  <ArrowRight className="cta-arrow w-5 h-5 shrink-0" />
                </button>
                <button onClick={onOpenDiagnostic}
                  className="min-h-[52px] px-6 rounded-full border border-white/25 hover:bg-white/10 text-white text-sm font-semibold btn-press cursor-pointer whitespace-nowrap transition-colors">
                  {state.diagnostic ? 'Retake level check' : 'Check level'}
                </button>
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-300 tabular-nums">
                  {breakdownTotal} min · {alreadyRewardedToday ? 'Replay mode' : '+120 XP'}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col items-center gap-4">
              <div className="relative">
                <MissionRing pct={pathProgressPct} size={196}>
                  <span className="sr-only">Session {pathProgressPct}% complete</span>
                </MissionRing>
                <div className="absolute inset-0 flex items-center justify-center">
                  <CoachOrb state={coachState} size={148} onClick={tapCoach} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 w-full max-w-sm text-center">
                {[
                  { v: `${pathProgressPct}%`, l: 'Mission' },
                  { v: `${todayMinutes}/${state.dailyGoalMinutes}m`, l: 'Today' },
                  { v: `${state.streakDays}d`, l: 'Streak' },
                ].map((m) => (
                  <div key={m.l} className="rounded-2xl bg-white/8 border border-white/10 px-2 py-2.5 backdrop-blur">
                    <p className="font-display text-lg font-extrabold leading-none tabular-nums">{m.v}</p>
                    <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-400">{m.l}</p>
                  </div>
                ))}
              </div>
              {nextThreshold && (
                <p className="text-center text-xs text-slate-300 max-w-sm leading-relaxed">
                  Next leap: <strong className="text-[#C7F36B]">{state.weakestSkill}</strong> is your lowest skill.
                  Average {skillAvg} → <strong className="text-white">{nextThreshold.level} at {nextThreshold.at}</strong>.
                </p>
              )}
            </div>
          </div>

          {/* Ritual steps: tap to preview each act of the mission */}
          <div className="mt-9 border-t border-white/12 pt-5">
            <div className="flex items-center justify-between gap-3">
              <Eyebrow tone="light">The ritual · five acts</Eyebrow>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400 tabular-nums">{completedStepsCount}/5 done</span>
            </div>
            <ol className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2.5">
              {pathNodes.map((node, i) => {
                const Icon = node.icon;
                const selected = ritualStep === i;
                return (
                  <li key={node.num}>
                    <button onClick={() => { setRitualStep(i); playUiTone('tap'); }} aria-pressed={selected}
                      className={`w-full min-h-[76px] sm:min-h-[92px] rounded-2xl px-2 py-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer btn-press transition-all ${selected ? 'bg-[#C7F36B] text-[#151B35] shadow-[0_14px_28px_-12px_rgba(199,243,107,.7)]' : 'bg-white/7 border border-white/10 text-slate-200 hover:bg-white/12'}`}>
                      <span className={`font-mono text-[9px] font-bold ${selected ? 'text-[#151B35]/60' : 'text-[#C7F36B]'}`}>{node.num}</span>
                      <Icon className="w-5 h-5" />
                      <span className="text-[10px] sm:text-xs font-bold leading-tight text-center">{node.title.replace('Quick ', '')}</span>
                      <span className={`font-mono text-[9px] tabular-nums ${selected ? 'text-[#151B35]/60' : 'text-slate-400'}`}>{node.duration}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div key={ritualStep} className="animate-word-in mt-3 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-white/7 border border-white/10 px-4 py-3.5">
              <p className="flex-1 text-sm text-slate-100 leading-relaxed">
                <strong className="text-white">{pathNodes[ritualStep].title}.</strong> {pathNodes[ritualStep].desc}
                <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#C7F36B]">{pathNodes[ritualStep].reward}</span>
              </p>
              <button onClick={pathNodes[ritualStep].action} disabled={pathNodes[ritualStep].disabled}
                className="shrink-0 min-h-[42px] px-5 rounded-full bg-white text-[#151B35] text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer btn-press disabled:opacity-40">
                Open act <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Phrase of the day flip + playable 14-day map */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {phraseOfDay && (
          <div className="lg:col-span-4 phrase-flip">
            <button onClick={() => { setPhraseFlipped((f) => !f); playUiTone('tap'); }}
              aria-label={phraseFlipped ? 'Show phrase' : `Reveal meaning of ${phraseOfDay.expression}`}
              className={`phrase-flip block w-full text-left cursor-pointer ${phraseFlipped ? 'flipped' : ''}`}>
              <span className="phrase-flip-inner block min-h-[218px]">
                <span className="phrase-face absolute inset-0 rounded-[24px] bg-gradient-to-br from-[#8067F8] to-[#4567F5] text-white p-5 flex flex-col shadow-glow-violet overflow-hidden">
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/75">Phrase of the day · {phraseOfDay.level} · tap to flip</span>
                  <span className="mt-auto font-display text-[30px] sm:text-4xl font-extrabold leading-[1.05]">“{phraseOfDay.expression}”</span>
                  <span className="mt-2 text-xs text-white/80">{phraseOfDay.category} · due for review</span>
                </span>
                <span className="phrase-face phrase-back rounded-[24px] bg-[#151B35] text-white p-5 flex flex-col shadow-hero overflow-hidden">
                  <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C7F36B]">{phraseOfDay.meaningEs}</span>
                  <span className="mt-3 text-sm leading-relaxed text-slate-100">{phraseOfDay.explanationEn}</span>
                  <span className="mt-auto text-sm italic text-slate-300">“{phraseOfDay.example}”</span>
                </span>
              </span>
            </button>
            <button onClick={() => onNavigate('speak', 'challenge')}
              className="cta-primary mt-3 w-full min-h-[48px] rounded-full bg-[#151B35] dark:bg-[#C7F36B] text-white dark:text-[#151B35] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer">
              <Mic className="w-4 h-4" /> Say it out loud <ArrowRight className="cta-arrow w-4 h-4" />
            </button>
          </div>
        )}

        <div className="lg:col-span-8 relative overflow-hidden rounded-[24px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111730] p-5 sm:p-6 shadow-card">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <Eyebrow tone="lime">The 14-day expedition</Eyebrow>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#151B35] dark:text-white">
                {state.completedDays.length} of 14 missions conquered
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400 tabular-nums">
              {state.xp} XP · {state.totalMinutes} min total
            </span>
          </div>

          <div className="relative mt-6">
            <div className="absolute left-[3.5%] right-[3.5%] top-[26px] h-[3px] rounded-full bg-slate-200 dark:bg-white/10" aria-hidden="true" />
            <div className="absolute left-[3.5%] top-[26px] h-[3px] rounded-full bg-gradient-to-r from-[#4567F5] via-[#8067F8] to-[#C7F36B] transition-all duration-700"
              style={{ width: `${Math.min(93, (state.completedDays.length / 14) * 93)}%` }} aria-hidden="true" />
            <ol className="relative grid grid-cols-7 gap-y-5">
              {FOURTEEN_DAY_PLAN.map((day) => {
                const done = state.completedDays.includes(day.day);
                const current = day.day === todayPlan.day && !done;
                const locked = day.day > todayPlan.day && !done;
                const selected = selectedDay === day.day;
                return (
                  <li key={day.day} className="flex flex-col items-center">
                    <button onClick={() => { setSelectedDay(day.day); playUiTone('tap'); }} aria-pressed={selected}
                      aria-label={`Day ${day.day}: ${day.title}${done ? ', completed' : current ? ', today' : locked ? ', locked' : ''}`}
                      className={`map-node relative z-10 flex h-[52px] w-[52px] sm:h-14 sm:w-14 items-center justify-center rounded-full font-display text-sm font-extrabold cursor-pointer ${current ? 'map-current bg-[#C7F36B] text-[#151B35]' : done ? 'bg-[#151B35] text-[#C7F36B] dark:bg-[#C7F36B] dark:text-[#151B35]' : 'bg-slate-100 text-slate-400 dark:bg-white/8 dark:text-slate-500'} ${selected ? 'ring-4 ring-[#8067F8]/45' : ''}`}>
                      {done ? <CheckCircle2 className="w-6 h-6" /> : locked ? <Lock className="w-4 h-4" /> : day.day}
                    </button>
                    <span className={`mt-1.5 font-mono text-[9px] uppercase tracking-wider ${current ? 'text-[#3B6200] dark:text-[#C7F36B] font-bold' : 'text-slate-400'}`}>
                      {current ? 'Today' : `Day ${day.day}`}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div key={selectedDay} className="animate-word-in mt-5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-[#F7F8FC] dark:bg-white/5 border border-slate-200/70 dark:border-white/8 px-4 py-3.5">
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-[#151B35] dark:text-white">
                Day {selectedPlan.day} · {selectedPlan.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {selectedPlan.theme} · {selectedPlan.focusSkill} focus. {selectedStatus === 'locked' ? 'Complete today’s mission to unlock the road ahead.' : selectedStatus === 'completed' ? 'Conquered. Replay it any time from the mission stage.' : selectedPlan.focusNote}
              </p>
            </div>
            {selectedStatus === 'current' && (
              <button onClick={onStartDailySession}
                className="cta-primary shrink-0 min-h-[46px] px-6 rounded-full bg-[#C7F36B] text-[#151B35] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer">
                <Play className="w-4 h-4 fill-[#151B35]" /> Play day {selectedPlan.day}
              </button>
            )}
          </div>
        </div>
      </section>

      <Marquee
        items={[
          'Speak daily',
          `${state.currentLevel} → ${state.targetLevel}`,
          `${state.streakDays} day streak`,
          'Connected speech',
          'C1 collocations',
          'Real AI feedback',
          `${state.xp} XP`,
        ]}
      />

      {/* CEFR journey + streak week: progress you can feel */}
      <Reveal>
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 relative overflow-hidden rounded-[24px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111730] p-5 sm:p-6 shadow-card">
            <Eyebrow tone="lime">02 / Journey</Eyebrow>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#151B35] dark:text-white">
              {state.currentLevel} today. {state.targetLevel} is the destination.
            </h2>
            <div className="mt-6 flex items-center" role="img" aria-label={`CEFR progress ${cefrPct}% from B2 to C2, currently ${state.currentLevel}`}>
              {CEFR_ORDER.map((level, i) => {
                const reached = i <= currentCefrIdx;
                const isCurrent = i === currentCefrIdx;
                return (
                  <div key={level} className="flex flex-1 items-center last:flex-none">
                    <div className="relative flex flex-col items-center">
                      {isCurrent && <span className="conic-ring animate-spin-slow absolute -inset-2 rounded-full" aria-hidden="true" />}
                      <span
                        className={`relative z-10 flex h-11 w-11 items-center justify-center rounded-full font-display text-[13px] font-extrabold ${
                          reached
                            ? 'bg-[#151B35] text-[#C7F36B] dark:bg-[#C7F36B] dark:text-[#151B35]'
                            : 'bg-slate-100 text-slate-400 dark:bg-white/8 dark:text-slate-500'
                        }`}
                      >
                        {level}
                      </span>
                      <span className="mt-2 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-400">
                        {isCurrent ? 'You' : level === state.targetLevel ? 'Goal' : ''}
                      </span>
                    </div>
                    {i < CEFR_ORDER.length - 1 && (
                      <div className="mx-1 mb-5 h-[3px] flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                        <div
                          className="animate-bar-grow h-full rounded-full bg-gradient-to-r from-[#4567F5] to-[#C7F36B]"
                          style={{ width: i < currentCefrIdx ? '100%' : i === currentCefrIdx ? `${cefrPct}%` : '0%' }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Speaking {state.skills.speaking} · Listening {state.skills.listening} · Vocabulary {state.skills.vocabulary} · Grammar {state.skills.grammar}
              {speakingDelta != null && speakingDelta !== 0 && (
                <span className="font-semibold text-[#3B6200] dark:text-[#C7F36B]"> · Speaking {speakingDelta > 0 ? '+' : ''}{speakingDelta} this week</span>
              )}
              {listeningDelta != null && listeningDelta !== 0 && (
                <span className="font-semibold text-[#3B6200] dark:text-[#C7F36B]"> · Listening {listeningDelta > 0 ? '+' : ''}{listeningDelta}</span>
              )}
            </p>
          </div>

          <div className="lg:col-span-5 rounded-[24px] bg-[#151B35] text-white p-5 sm:p-6 shadow-hero relative overflow-hidden">
            <div className="absolute inset-0 dot-grid opacity-50 pointer-events-none" aria-hidden="true" />
            <div className="relative">
              <div className="flex items-start justify-between">
                <div>
                  <Eyebrow tone="light">03 / Streak</Eyebrow>
                  <p className="mt-1 font-display text-4xl font-extrabold leading-none">
                    <CountUp value={state.streakDays} />
                    <span className="ml-1 text-lg font-bold text-slate-300">days</span>
                  </p>
                </div>
                <Flame className={`h-8 w-8 text-[#FF8A75] fill-[#FF8A75] ${state.streakDays >= 3 ? 'animate-streak-pulse' : ''}`} />
              </div>
              <div className="mt-5 flex items-end gap-2" role="img" aria-label="Minutes practised each of the last 7 days">
                {weekDays.map((day, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="font-mono text-[9px] text-slate-400 tabular-nums">{day.mins > 0 ? `${day.mins}m` : ''}</span>
                    <div className="flex h-16 w-full items-end rounded-lg bg-white/6 p-1">
                      <div
                        className={`animate-bar-grow w-full rounded-md ${day.isToday ? 'bg-[#C7F36B]' : day.mins > 0 ? 'bg-[#4567F5]' : 'bg-white/12'}`}
                        style={{ height: `${Math.max(8, Math.round((day.mins / weekMax) * 100))}%`, animationDelay: `${i * 70}ms` }}
                      />
                    </div>
                    <span className={`font-mono text-[10px] uppercase ${day.isToday ? 'text-[#C7F36B] font-bold' : 'text-slate-400'}`}>{day.label}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400 tabular-nums">
                {state.weeklyMinutes}/{weeklyGoalMin} min this week · {weeklyPct}% · {monthlyMin} min this month
              </p>
            </div>
          </div>
        </section>
      </Reveal>

      {/* 3. TODAY'S LEARNING PATH + LIVE VOICE QUICK ACTION */}
      <section className="space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <Eyebrow tone="lime">01 / Path</Eyebrow>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#151B35] dark:text-white">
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
                  className={`card-glare relative w-full text-left rounded-2xl px-3.5 py-3.5 flex items-center gap-3 transition-all border lg:w-[calc(100%-2.5rem)] ${Number(node.num) % 2 === 0 ? 'lg:ml-10' : ''} ${
                    isLocked
                      ? 'bg-slate-50/90 dark:bg-[#10162B] border-slate-200/60 dark:border-white/5 opacity-75 cursor-not-allowed'
                      : isNext
                      ? 'bg-white dark:bg-[#171E3B] border-[#4567F5]/65 dark:border-[#86A0FF]/55 shadow-md shadow-[#4567F5]/10 card-lift spotlight cursor-pointer'
                      : 'bg-white dark:bg-[#141A33] border-slate-200/75 dark:border-white/8 shadow-card card-lift spotlight cursor-pointer'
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
                        <span className="font-mono text-sm font-bold text-[#82C91E] dark:text-[#C7F36B] mr-2">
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
              className="card-glare w-full text-left rounded-3xl bg-[#151B35] dot-grid text-white p-5 shadow-hero card-lift spotlight cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C7F36B]">
                  Live / Voice partner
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
              <Eyebrow tone="lime">02 / Coach</Eyebrow>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#151B35] dark:text-white leading-tight">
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
                className={`card-glare rounded-2xl bg-white dark:bg-[#141A33] border p-4 shadow-card flex flex-col justify-between gap-3 transition-all ${idx === 1 ? 'md:translate-y-4' : ''} ${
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
          <div>
            <Eyebrow tone="lime">03 / Progress</Eyebrow>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#151B35] dark:text-white">
              Progress snapshot
            </h2>
          </div>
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
                <CountUp value={state.weeklyMinutes} suffix="m" />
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
                <CountUp value={state.streakDays} /> {state.streakDays === 1 ? 'day' : 'days'}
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
                <CountUp value={state.totalMinutes} suffix="m" />
              </p>
              <p className="mt-1 text-[11px] text-[#3B6200] dark:text-[#C7F36B] tabular-nums">
                <CountUp value={state.xp} /> XP accumulated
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
