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

export interface CoachWeakness {
  id: string;
  title: string;
  tag: string;
  whatWeNoticed: string;
  realExample?: string;
  whyItHappens: string;
  howToImprove: string;
  actionLabel: string;
  targetTab: 'speak' | 'listen' | 'learn';
  targetSubMode?: string;
}

/**
 * Generates up to 3 evidence-backed weaknesses strictly from real stored state.
 * Never fabricates mistakes, quotes, or progress numbers.
 */
export function getTopWeaknesses(state: UserState): CoachWeakness[] {
  const list: CoachWeakness[] = [];
  const latestReport = state.speechReports[0];
  const topMistake = state.recurringMistakes[0];
  const secondMistake = state.recurringMistakes[1];
  const strugglingVocab = state.vocab.filter((v) => !v.mastered && v.easeFactor < 2.4);
  const unreviewedCount = state.vocab.filter((v) => v.repetitions === 0).length;

  // 1. Weakest core skill with real evidence
  const avg = Math.round(
    (state.skills.speaking + state.skills.listening + state.skills.vocabulary + state.skills.grammar) / 4
  );
  if (state.weakestSkill === 'Speaking') {
    const gap = Math.max(0, state.skills.listening - state.skills.speaking);
    const wpmNote = latestReport?.wordsPerMinute
      ? `Your latest analyzed turn ran at ${latestReport.wordsPerMinute} words/min.`
      : `Current score: ${state.skills.speaking}/100${gap > 0 ? ` (${gap} pts below Listening)` : ''}.`;
    const fillerQuote =
      latestReport?.fillerWordsDetected && latestReport.fillerWordsDetected.length > 0
        ? `Repeated fillers noticed: "${latestReport.fillerWordsDetected.slice(0, 3).join('", "')}".`
        : latestReport?.mainMistakes[0]
        ? `From your session: "${latestReport.mainMistakes[0].whatYouSaid}" → "${latestReport.mainMistakes[0].better}"`
        : undefined;

    list.push({
      id: 'weak-speaking',
      title: 'Spontaneous speaking speed',
      tag: 'Priority skill',
      whatWeNoticed: `${wpmNote} Retrieving nuanced C1 phrases under time pressure is your highest-leverage gap.`,
      realExample: fillerQuote,
      whyItHappens: `Your passive understanding (${state.skills.listening}/100) and grammar (${state.skills.grammar}/100) sit ahead of active speaking retrieval.`,
      howToImprove: 'Run one 90-second timed challenge with minimal prep and push through pauses using natural hedging.',
      actionLabel: 'Start 90s challenge',
      targetTab: 'speak',
      targetSubMode: 'challenge',
    });
  } else if (state.weakestSkill === 'Listening') {
    list.push({
      id: 'weak-listening',
      title: 'Real-speed connected speech',
      tag: 'Priority skill',
      whatWeNoticed: `Listening (${state.skills.listening}/100) is currently below your ${avg}/100 average across skills.`,
      whyItHappens: 'Fast native reductions and weak forms mask words you already know when written down.',
      howToImprove: 'Complete one audio lab without subtitles first, then inspect the connected-speech breakdown.',
      actionLabel: 'Open Listening Lab',
      targetTab: 'listen',
    });
  } else {
    list.push({
      id: 'weak-core',
      title: `Active ${state.weakestSkill.toLowerCase()}`,
      tag: 'Priority skill',
      whatWeNoticed: `${state.weakestSkill} (${
        state.weakestSkill === 'Vocabulary' ? state.skills.vocabulary : state.skills.grammar
      }/100) is your lowest core index right now.`,
      whyItHappens: 'Knowing advanced structures passively is different from producing them accurately on demand.',
      howToImprove: 'Complete 3 active-recall items and write one original sentence for instant AI feedback.',
      actionLabel: 'Practice in Learn',
      targetTab: 'learn',
    });
  }

  // 2. Top real recurring mistake from stored history
  if (topMistake) {
    list.push({
      id: `weak-mistake-${topMistake.id}`,
      title: topMistake.pattern,
      tag: `Spotted ${topMistake.count}x`,
      whatWeNoticed: topMistake.explanation,
      realExample: `"${topMistake.exampleBad}" → "${topMistake.exampleBetter}"`,
      whyItHappens: 'Direct phrasing transfer from Spanish often sneaks back in when speaking fast.',
      howToImprove: 'Drill the clean English pattern aloud three times before your next conversation.',
      actionLabel: 'Drill in Grammar',
      targetTab: 'learn',
    });
  }

  // 3. Pronunciation honesty / second mistake / struggling SM-2 vocab
  if (state.skills.pronunciation === null) {
    list.push({
      id: 'weak-pronunciation-unmeasured',
      title: 'Pronunciation & stress (not measured yet)',
      tag: 'Audio needed',
      whatWeNoticed: 'No audio-based pronunciation recording has been analyzed yet, so this skill is unmeasured.',
      whyItHappens: 'Text-only sessions cannot evaluate vowel clarity, word stress, or natural intonation.',
      howToImprove: 'Record one short echo in Shadowing Studio to get real audio-based coaching.',
      actionLabel: 'Open Shadowing',
      targetTab: 'speak',
      targetSubMode: 'shadowing',
    });
  } else if (secondMistake) {
    list.push({
      id: `weak-mistake-${secondMistake.id}`,
      title: secondMistake.pattern,
      tag: `Spotted ${secondMistake.count}x`,
      whatWeNoticed: secondMistake.explanation,
      realExample: `"${secondMistake.exampleBad}" → "${secondMistake.exampleBetter}"`,
      whyItHappens: 'High-frequency filler wording replaces sharper C1 phrasing under cognitive load.',
      howToImprove: 'Swap this habit out intentionally during your next AI voice roleplay.',
      actionLabel: 'Try a roleplay',
      targetTab: 'speak',
      targetSubMode: 'roleplay',
    });
  } else if (strugglingVocab.length > 0 || unreviewedCount > 0) {
    const sample = strugglingVocab[0] || state.vocab.find((v) => v.repetitions === 0);
    list.push({
      id: 'weak-vocab-recall',
      title: 'Active vocabulary retrieval',
      tag: strugglingVocab.length > 0 ? `${strugglingVocab.length} tricky` : `${unreviewedCount} queued`,
      whatWeNoticed:
        strugglingVocab.length > 0
          ? `Some saved expressions have dropped below baseline recall ease and need reinforcement.`
          : `${unreviewedCount} saved C1 expressions haven't been actively recalled yet.`,
      realExample: sample ? `Target phrase: "${sample.expression}" (${sample.meaningEs})` : undefined,
      whyItHappens: 'Expressions fade unless you retrieve them actively from a situational cue.',
      howToImprove: 'Use Smart Review to type each phrase from context before revealing the answer.',
      actionLabel: 'Open Smart Review',
      targetTab: 'learn',
    });
  }

  return list.slice(0, 3);
}

/**
 * Returns real accumulated minutes over the last 4 recorded weekly snapshots (~1 month).
 * Never invents missing weeks.
 */
export function getMonthlyMinutes(state: UserState): number {
  const recent = state.weeklySnapshots.slice(-4);
  if (recent.length === 0) return state.weeklyMinutes;
  return recent.reduce((acc, s) => acc + s.minutes, 0);
}
