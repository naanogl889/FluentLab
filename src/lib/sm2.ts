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
