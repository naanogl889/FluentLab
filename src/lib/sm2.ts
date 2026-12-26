import { type SessionDuration, type VocabItem } from '../types';

export type ReviewQuality = 1 | 2 | 3 | 4; // 1 Again, 2 Hard, 3 Good, 4 Easy

/**
 * Genuine SM-2 spaced repetition update.
 * Quality 1 (Again) resets repetitions and schedules short retry.
 * Quality 2 (Hard) keeps moderate interval growth.
 * Quality 3 (Good) standard SM-2 progression.
 * Quality 4 (Easy) accelerates spacing cleanly.
 */
export function applySM2(item: VocabItem, quality: ReviewQuality): VocabItem {
  const mappedQ = quality === 1 ? 1 : quality === 2 ? 3 : quality === 3 ? 4 : 5;
  let { repetitions, intervalDays, easeFactor } = item;

  if (mappedQ < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = quality === 4 ? 7 : 4;
    } else {
      const bonus = quality === 4 ? 1.3 : quality === 2 ? 0.85 : 1.0;
      intervalDays = Math.max(2, Math.round(intervalDays * easeFactor * bonus));
    }
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - mappedQ) * (0.08 + (5 - mappedQ) * 0.02))).toFixed(2))
  );

  const due = new Date();
  due.setDate(due.getDate() + intervalDays);

  return {
    ...item,
    repetitions,
    intervalDays,
    easeFactor,
    dueDate: due.toISOString(),
    lastReviewed: new Date().toISOString(),
    mastered: repetitions >= 3 && intervalDays >= 10,
  };
}

export function getDueVocab(vocab: VocabItem[]): VocabItem[] {
  const now = Date.now();
  return vocab
    .filter((v) => new Date(v.dueDate).getTime() <= now)
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
}

/**
 * Smart spaced-repetition priority queue:
 * Prioritises struggled items (low easeFactor / reset repetitions),
 * overdue age, and high-value spoken categories (Collocations, Phrasal Verbs, Discourse Markers).
 */
export function getSmartReviewQueue(
  vocab: VocabItem[],
  weakMistakePatterns: string[] = []
): VocabItem[] {
  const now = Date.now();
  const mistakeText = weakMistakePatterns.join(' ').toLowerCase();

  const scoreItem = (v: VocabItem) => {
    const dueMs = new Date(v.dueDate).getTime();
    const isDue = dueMs <= now;
    const overdueDays = Math.max(0, (now - dueMs) / 86400000);
    let priority = isDue ? 100 : 0;
    priority += Math.min(40, overdueDays * 8);
    priority += Math.max(0, (2.6 - v.easeFactor) * 40);
    if (v.repetitions === 0) priority += 18;
    if (v.mastered) priority -= 30;
    if (
      v.category === 'Collocations' ||
      v.category === 'Phrasal Verbs' ||
      v.category === 'Discourse Markers'
    ) {
      priority += 6;
    }
    if (
      mistakeText &&
      (mistakeText.includes('opinion') && v.category === 'Discourse Markers') ||
      (mistakeText.includes('collocation') && v.category === 'Collocations')
    ) {
      priority += 14;
    }
    return priority;
  };

  return [...vocab].sort((a, b) => scoreItem(b) - scoreItem(a));
}

export function getClozeSentence(example: string, expression: string): string {
  const core = expression
    .replace(/^to\s+/i, '')
    .replace(/\s+something$/i, '')
    .replace(/\s+someone$/i, '')
    .trim();
  const words = core.split(/\s+/);
  const firstTwo = words.slice(0, Math.min(2, words.length)).join('\\s+');
  const fullEsc = core.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regexFull = new RegExp(fullEsc, 'i');
  if (regexFull.test(example)) {
    return example.replace(regexFull, '____________');
  }
  const stem = words[0]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (stem && stem.length >= 4) {
    const stemRe = new RegExp(`\\b${stem}\\w*(\\s+\\w+)?`, 'i');
    if (stemRe.test(example)) {
      return example.replace(stemRe, '____________');
    }
  }
  if (firstTwo) {
    const re2 = new RegExp(firstTwo, 'i');
    if (re2.test(example)) return example.replace(re2, '____________');
  }
  return example;
}

export interface AdaptiveAllocation {
  total: SessionDuration;
  reviewMin: number;
  listeningMin: number;
  speakingMin: number;
  vocabMin: number;
  feedbackMin: number;
  note: string;
}

export function getAdaptiveSessionPlan(
  duration: SessionDuration,
  weakestSkill: 'Speaking' | 'Listening' | 'Vocabulary' | 'Grammar'
): AdaptiveAllocation {
  const base =
    duration === 10
      ? { reviewMin: 1, listeningMin: 3, speakingMin: 4, vocabMin: 1, feedbackMin: 1 }
      : duration === 20
      ? { reviewMin: 2, listeningMin: 6, speakingMin: 8, vocabMin: 3, feedbackMin: 1 }
      : { reviewMin: 2, listeningMin: 4, speakingMin: 6, vocabMin: 2, feedbackMin: 1 };

  if (weakestSkill === 'Listening') {
    return {
      total: duration,
      reviewMin: base.reviewMin,
      listeningMin: base.listeningMin + 1,
      speakingMin: Math.max(3, base.speakingMin - 1),
      vocabMin: base.vocabMin,
      feedbackMin: base.feedbackMin,
      note: 'Listening weight increased slightly to sharpen connected speech recognition.',
    };
  }
  if (weakestSkill === 'Vocabulary') {
    return {
      total: duration,
      reviewMin: base.reviewMin,
      listeningMin: base.listeningMin,
      speakingMin: Math.max(3, base.speakingMin - 1),
      vocabMin: base.vocabMin + 1,
      feedbackMin: base.feedbackMin,
      note: 'Active expression production boosted today to build natural C1 range.',
    };
  }
  if (weakestSkill === 'Grammar') {
    return {
      total: duration,
      reviewMin: base.reviewMin + 1,
      listeningMin: Math.max(2, base.listeningMin - 1),
      speakingMin: base.speakingMin,
      vocabMin: base.vocabMin,
      feedbackMin: base.feedbackMin,
      note: 'Targeted complex-structure review added before spontaneous speaking.',
    };
  }
  return {
    total: duration,
    ...base,
    note: 'Speaking-first weighting keeps spontaneous fluency at roughly 40% of today’s session.',
  };
}
