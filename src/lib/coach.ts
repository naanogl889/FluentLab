import { type CEFRLevel, type DailyPlanDay, type UserState } from '../types';
import { getDueVocab } from './sm2';

export type ActivityStatus = 'not_started' | 'in_progress' | 'completed' | 'locked';

export const CEFR_ORDER: CEFRLevel[] = ['B2', 'B2+', 'C1', 'C1+', 'C2'];

export function getCEFRProgressPct(level: CEFRLevel): number {
  const idx = CEFR_ORDER.indexOf(level);
  if (idx <= 0) return 15;
  return Math.round(((idx + 0.5) / CEFR_ORDER.length) * 100);
}

export function getSkillDelta(state: UserState, skill: 'speaking' | 'listening' | 'vocabulary' | 'grammar'): number | null {
  const snaps = state.weeklySnapshots;
  if (!snaps || snaps.length < 2) return null;
  const current = state.skills[skill];
  const previous = snaps[snaps.length - 2][skill];
  return current - previous;
}

export function isSameLocalDay(isoA: string, isoB: string): boolean {
  const a = new Date(isoA);
  const b = new Date(isoB);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function getTodayActivitySignals(state: UserState, todayPlan: DailyPlanDay) {
  const nowIso = new Date().toISOString();
  const todayCompleted = state.completedDays.includes(todayPlan.day);

  const reviewedTodayCount = state.vocab.filter(
    (v) => v.lastReviewed && isSameLocalDay(v.lastReviewed, nowIso)
  ).length;

  const dueVocabCount = getDueVocab(state.vocab).length;

  const listeningDone = todayCompleted || state.completedListeningIds.includes(todayPlan.listeningId);
  const listeningAttemptedToday = state.history.some(
    (h) => h.type === 'listening' && isSameLocalDay(h.date, nowIso)
  );

  const spokeToday = state.history.some(
    (h) => (h.type === 'speaking' || h.type === 'daily_session') && isSameLocalDay(h.date, nowIso)
  );
  const speechReportToday = state.speechReports.some((r) => isSameLocalDay(r.analyzedAt, nowIso));

  const grammarDoneToday =
    state.completedGrammarIds.includes(todayPlan.grammarId) ||
    state.history.some((h) => h.type === 'learn' && isSameLocalDay(h.date, nowIso));

  const reviewStatus: ActivityStatus = todayCompleted || reviewedTodayCount >= 3
    ? 'completed'
    : reviewedTodayCount > 0
    ? 'in_progress'
    : 'not_started';

  const listeningStatus: ActivityStatus = listeningDone
    ? 'completed'
    : listeningAttemptedToday
    ? 'in_progress'
    : 'not_started';

  const speakingStatus: ActivityStatus = todayCompleted || speechReportToday
    ? 'completed'
    : spokeToday
    ? 'in_progress'
    : 'not_started';

  const vocabStatus: ActivityStatus = todayCompleted || (reviewedTodayCount >= 3 && grammarDoneToday)
    ? 'completed'
    : reviewedTodayCount > 0 || grammarDoneToday
    ? 'in_progress'
    : 'not_started';

  const coreDoneCount = [reviewStatus, listeningStatus, speakingStatus, vocabStatus].filter(
    (s) => s === 'completed'
  ).length;
  const anyCoreStarted = [reviewStatus, listeningStatus, speakingStatus, vocabStatus].some(
    (s) => s === 'completed' || s === 'in_progress'
  );

  // Genuine prerequisite: Daily Results unlocks once you complete or start today's session / any core step
  const resultsStatus: ActivityStatus = todayCompleted
    ? 'completed'
    : anyCoreStarted
    ? 'in_progress'
    : 'locked';

  const reviewPct = reviewStatus === 'completed' ? 100 : Math.min(85, Math.round((reviewedTodayCount / 3) * 100));
  const vocabPct =
    vocabStatus === 'completed'
      ? 100
      : Math.min(85, (reviewedTodayCount > 0 ? 45 : 0) + (grammarDoneToday ? 40 : 0));

  return {
    todayCompleted,
    reviewedTodayCount,
    dueVocabCount,
    coreDoneCount,
    review: { status: reviewStatus, pct: reviewPct },
    listening: { status: listeningStatus, pct: listeningStatus === 'completed' ? 100 : listeningAttemptedToday ? 50 : 0 },
    speaking: { status: speakingStatus, pct: speakingStatus === 'completed' ? 100 : spokeToday ? 50 : 0 },
    vocab: { status: vocabStatus, pct: vocabPct },
    results: { status: resultsStatus, pct: todayCompleted ? 100 : anyCoreStarted ? Math.round((coreDoneCount / 4) * 100) : 0 },
  };
}

export function getPersonalizedCoachMessage(state: UserState, todayPlan: DailyPlanDay): {
  heroSummary: string;
  coachNote: string;
  badgeText: string;
} {
  const listeningDelta = getSkillDelta(state, 'listening');
  const speakingDelta = getSkillDelta(state, 'speaking');
  const topMistake = state.recurringMistakes[0];
  const latestReport = state.speechReports[0];
  const todayCompleted = state.completedDays.includes(todayPlan.day);

  // Hero summary (concise, max 2–3 lines, grounded in real state)
  let heroSummary = `Today’s focus: ${todayPlan.title}. ${todayPlan.focusNote}`;
  if (todayCompleted) {
    heroSummary = `Day ${todayPlan.day} complete. Replay today’s session anytime or jump into a quick AI voice chat to reinforce your fluency.`;
  } else if (latestReport && latestReport.mainFocusForTomorrow) {
    heroSummary = latestReport.mainFocusForTomorrow;
  } else if (listeningDelta !== null && listeningDelta > 0 && state.weakestSkill === 'Speaking') {
    heroSummary = `Listening is up +${listeningDelta} pts. Today, build confident ${state.currentLevel}→${state.targetLevel} speaking without pausing to translate.`;
  } else if (speakingDelta !== null && speakingDelta > 0) {
    heroSummary = `Speaking is up +${speakingDelta} pts. Keep momentum with natural hedging and real-speed ${todayPlan.focusSkill.toLowerCase()}.`;
  }

  // Personal coach insight card (strictly honest, from stored history)
  let coachNote = '';
  let badgeText = `Focus: ${state.weakestSkill}`;

  if (state.streakDays >= 5) {
    badgeText = `${state.streakDays}-day streak`;
    coachNote = `Great consistency — ${state.streakDays} consecutive days logged. `;
  } else if (state.streakDays >= 2) {
    badgeText = `${state.streakDays}-day streak`;
    coachNote = `You’ve practiced ${state.streakDays} consecutive days. `;
  } else {
    coachNote = `Every 10–20 minute session builds automatic recall. `;
  }

  if (listeningDelta !== null && listeningDelta > 0 && state.skills.speaking < state.skills.listening) {
    coachNote += `Your listening is improving (+${listeningDelta} pts vs. last week), while speaking (${state.skills.speaking}/100) still has the most room to grow.`;
  } else if (speakingDelta !== null && speakingDelta > 0) {
    coachNote += `Speaking accuracy climbed +${speakingDelta} pts vs. last week (${state.skills.speaking}/100).${
      topMistake ? ` Watch out for "${topMistake.pattern.toLowerCase()}".` : ''
    }`;
  } else if (topMistake) {
    coachNote += `Recent pattern to clean up: ${topMistake.pattern.toLowerCase()} (spotted ${topMistake.count}x).`;
  } else {
    coachNote += `Complete a speaking or listening task today to unlock personalized coaching trends.`;
  }

  return { heroSummary, coachNote, badgeText };
}

export function getCategoryMasteryPct(state: UserState, category?: string): number {
  const pool = category ? state.vocab.filter((v) => v.category === category) : state.vocab;
  if (pool.length === 0) return 0;
  const mastered = pool.filter((v) => v.mastered).length;
  return Math.round((mastered / pool.length) * 100);
}
