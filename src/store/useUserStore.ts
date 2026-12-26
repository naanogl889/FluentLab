import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type CEFRLevel,
  type DiagnosticResult,
  type EnglishAccent,
  type SessionDuration,
  type SessionHistoryItem,
  type SpeechAnalysisReport,
  type UserState,
  type VocabItem,
  type VoicePreferences,
} from '../types';
import { BADGE_DEFINITIONS, INITIAL_USER_STATE } from '../data/plan';
import { applySM2, type ReviewQuality } from '../lib/sm2';
import {
  downloadBackupJson,
  getLegacyLocalStorageState,
  idbClearUserState,
  idbGetUserState,
  idbSetUserState,
} from '../lib/db';

const STORAGE_KEY = 'fluent_lab_state_v1';

function computeEstimatedCEFR(avg: number): CEFRLevel {
  if (avg >= 90) return 'C2';
  if (avg >= 85) return 'C1+';
  if (avg >= 78) return 'C1';
  if (avg >= 70) return 'B2+';
  return 'B2';
}

function computeWeakest(skills: UserState['skills']): UserState['weakestSkill'] {
  const entries: Array<[UserState['weakestSkill'], number]> = [
    ['Speaking', skills.speaking],
    ['Listening', skills.listening],
    ['Vocabulary', skills.vocabulary],
    ['Grammar', skills.grammar],
  ];
  entries.sort((a, b) => a[1] - b[1]);
  return entries[0][0];
}

function unlockNewBadges(state: UserState): UserState {
  const unlocked = new Set(state.unlockedBadges);
  for (const badge of BADGE_DEFINITIONS) {
    if (badge.check(state)) unlocked.add(badge.id);
  }
  return { ...state, unlockedBadges: Array.from(unlocked) };
}

function syncLatestSnapshot(
  snapshots: UserState['weeklySnapshots'],
  skills: UserState['skills'],
  addedMinutes: number
): UserState['weeklySnapshots'] {
  if (!snapshots || snapshots.length === 0) {
    return [
      {
        label: 'This wk',
        speaking: skills.speaking,
        listening: skills.listening,
        vocabulary: skills.vocabulary,
        grammar: skills.grammar,
        minutes: addedMinutes,
      },
    ];
  }
  const updated = [...snapshots];
  const last = updated[updated.length - 1];
  updated[updated.length - 1] = {
    ...last,
    speaking: skills.speaking,
    listening: skills.listening,
    vocabulary: skills.vocabulary,
    grammar: skills.grammar,
    minutes: Math.max(0, last.minutes + addedMinutes),
  };
  return updated;
}

function computeNextStreak(lastActiveIso: string, currentStreak: number): number {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const last = new Date(lastActiveIso);
  if (Number.isNaN(last.getTime())) return Math.max(1, currentStreak);
  const lastStr = `${last.getFullYear()}-${last.getMonth()}-${last.getDate()}`;
  if (lastStr === todayStr) return Math.max(1, currentStreak);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yestStr = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  if (lastStr === yestStr) return currentStreak + 1;
  return 1;
}

function mergeState(parsed: Partial<UserState> | null): UserState {
  if (!parsed) return INITIAL_USER_STATE;
  return {
    ...INITIAL_USER_STATE,
    ...parsed,
    skills: { ...INITIAL_USER_STATE.skills, ...(parsed.skills || {}) },
    voicePrefs: {
      selectedVoiceURI: '',
      speechRate: 1.0,
      preferOnDeviceRecognition: true,
      ...(parsed.voicePrefs || {}),
    },
    learningObjectives: Array.isArray(parsed.learningObjectives)
      ? parsed.learningObjectives
      : ['Sound natural expressing nuanced opinions', 'Catch connected speech at natural speed'],
    vocab: Array.isArray(parsed.vocab) && parsed.vocab.length > 0 ? parsed.vocab : INITIAL_USER_STATE.vocab,
    weeklySnapshots:
      Array.isArray(parsed.weeklySnapshots) && parsed.weeklySnapshots.length > 0
        ? parsed.weeklySnapshots
        : INITIAL_USER_STATE.weeklySnapshots,
    rewardedKeys: Array.isArray(parsed.rewardedKeys)
      ? parsed.rewardedKeys
      : [
          ...(parsed.completedDays || []).map((d) => `daily:${d}`),
          ...(parsed.completedListeningIds || []).map((id) => `listen:${id}`),
          ...(parsed.completedGrammarIds || []).map((id) => `grammar:${id}`),
        ],
  };
}

function loadInitialSyncState(): UserState {
  if (typeof window === 'undefined') return INITIAL_USER_STATE;
  return mergeState(getLegacyLocalStorageState());
}

export function useUserStore() {
  const [state, setState] = useState<UserState>(loadInitialSyncState);
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('localstorage');
  const hydratedRef = useRef(false);

  // Hydrate from IndexedDB on mount (migrates legacy localStorage state automatically)
  useEffect(() => {
    let active = true;
    (async () => {
      const fromIdb = await idbGetUserState();
      if (!active) return;
      if (fromIdb) {
        setState(mergeState(fromIdb));
        setStorageBackend('indexeddb');
      } else {
        const legacy = getLegacyLocalStorageState();
        const seed = mergeState(legacy);
        const saved = await idbSetUserState(seed);
        if (active && saved) setStorageBackend('indexeddb');
      }
      hydratedRef.current = true;
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist every update to IndexedDB (and keep lightweight localStorage mirror for instant paint)
  useEffect(() => {
    if (!hydratedRef.current) return;
    void idbSetUserState(state).then((ok) => {
      if (ok) setStorageBackend('indexeddb');
    });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors — IndexedDB is the primary store
    }
  }, [state]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', state.theme === 'dark');
    }
  }, [state.theme]);

  const updateProfile = useCallback(
    (
      patch: Partial<
        Pick<
          UserState,
          'name' | 'dailyGoalMinutes' | 'preferredAccent' | 'targetLevel' | 'learningObjectives'
        >
      >
    ) => {
      setState((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const updateVoicePrefs = useCallback((patch: Partial<VoicePreferences>) => {
    setState((prev) => ({
      ...prev,
      voicePrefs: {
        selectedVoiceURI: '',
        speechRate: 1.0,
        preferOnDeviceRecognition: true,
        ...(prev.voicePrefs || {}),
        ...patch,
      },
    }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const setDailyGoal = useCallback((minutes: SessionDuration) => {
    setState((prev) => ({ ...prev, dailyGoalMinutes: minutes }));
  }, []);

  const setPreferredAccent = useCallback((accent: EnglishAccent) => {
    setState((prev) => ({ ...prev, preferredAccent: accent }));
  }, []);

  const recordSpeechReport = useCallback((report: SpeechAnalysisReport) => {
    setState((prev) => {
      const nextSkills = {
        speaking: Math.round(prev.skills.speaking * 0.6 + ((report.scores.fluency + report.scores.coherence) / 2) * 0.4),
        listening: prev.skills.listening,
        vocabulary: Math.round(prev.skills.vocabulary * 0.7 + report.scores.vocabulary * 0.3),
        grammar: Math.round(prev.skills.grammar * 0.7 + report.scores.grammar * 0.3),
        pronunciation:
          report.pronunciationAvailable && report.scores.pronunciation !== null
            ? prev.skills.pronunciation === null
              ? report.scores.pronunciation
              : Math.round(prev.skills.pronunciation * 0.6 + report.scores.pronunciation * 0.4)
            : prev.skills.pronunciation,
      };
      const avg = (nextSkills.speaking + nextSkills.listening + nextSkills.vocabulary + nextSkills.grammar) / 4;
      const minutes = Math.max(2, Math.round((report.durationSeconds || 90) / 60) + 1);

      // Update recurring mistakes intelligently
      const updatedMistakes = [...prev.recurringMistakes];
      for (const m of report.mainMistakes.slice(0, 2)) {
        const existing = updatedMistakes.find(
          (rm) => rm.pattern.toLowerCase() === m.category.toLowerCase() || rm.exampleBad.toLowerCase() === m.whatYouSaid.toLowerCase()
        );
        if (existing) {
          existing.count += 1;
          existing.lastSeen = new Date().toISOString();
          existing.exampleBad = m.whatYouSaid;
          existing.exampleBetter = m.better;
        } else {
          updatedMistakes.unshift({
            id: `rm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pattern: m.category,
            exampleBad: m.whatYouSaid,
            exampleBetter: m.better,
            explanation: m.explanation,
            count: 1,
            lastSeen: new Date().toISOString(),
          });
        }
      }

      const histItem: SessionHistoryItem = {
        id: `h-${Date.now()}`,
        date: new Date().toISOString(),
        minutes,
        type: 'speaking',
        title: report.prompt.slice(0, 56) + (report.prompt.length > 56 ? '…' : ''),
        score: report.overallScore,
        skill: 'Speaking',
      };

      const next: UserState = {
        ...prev,
        skills: nextSkills,
        currentLevel: computeEstimatedCEFR(avg),
        weakestSkill: computeWeakest(nextSkills),
        personalFocusText: report.mainFocusForTomorrow || prev.personalFocusText,
        streakDays: computeNextStreak(prev.lastActiveDate, prev.streakDays),
        xp: prev.xp + 65,
        totalMinutes: prev.totalMinutes + minutes,
        weeklyMinutes: prev.weeklyMinutes + minutes,
        weeklySnapshots: syncLatestSnapshot(prev.weeklySnapshots, nextSkills, minutes),
        conversationsCount: prev.conversationsCount + 1,
        speechReports: [{ ...report, id: `sr-${Date.now()}` }, ...prev.speechReports].slice(0, 20),
        history: [histItem, ...prev.history].slice(0, 40),
        recurringMistakes: updatedMistakes.slice(0, 8),
        lastActiveDate: new Date().toISOString(),
      };
      return unlockNewBadges(next);
    });
  }, []);

  const recordListeningCompletion = useCallback((exerciseId: string, title: string, scorePercent: number) => {
    setState((prev) => {
      const rewardKey = `listen:${exerciseId}`;
      const existingKeys = prev.rewardedKeys || [];
      const alreadyRewarded = existingKeys.includes(rewardKey) || prev.completedListeningIds.includes(exerciseId);
      const completed = Array.from(new Set([...prev.completedListeningIds, exerciseId]));
      const nextListening = alreadyRewarded
        ? prev.skills.listening
        : Math.round(prev.skills.listening * 0.65 + scorePercent * 0.35);
      const nextSkills = { ...prev.skills, listening: nextListening };
      const avg = (nextSkills.speaking + nextSkills.listening + nextSkills.vocabulary + nextSkills.grammar) / 4;
      const xpGain = alreadyRewarded ? 0 : 45;
      const histItem: SessionHistoryItem = {
        id: `h-${Date.now()}`,
        date: new Date().toISOString(),
        minutes: 4,
        type: 'listening',
        title: alreadyRewarded ? `${title} (replay)` : title,
        score: scorePercent,
        skill: 'Listening',
      };
      const next: UserState = {
        ...prev,
        completedListeningIds: completed,
        rewardedKeys: alreadyRewarded ? existingKeys : [...existingKeys, rewardKey],
        skills: nextSkills,
        currentLevel: computeEstimatedCEFR(avg),
        weakestSkill: computeWeakest(nextSkills),
        streakDays: computeNextStreak(prev.lastActiveDate, prev.streakDays),
        lastActiveDate: new Date().toISOString(),
        xp: prev.xp + xpGain,
        totalMinutes: prev.totalMinutes + 4,
        weeklyMinutes: prev.weeklyMinutes + 4,
        weeklySnapshots: syncLatestSnapshot(prev.weeklySnapshots, nextSkills, 4),
        history: [histItem, ...prev.history].slice(0, 40),
      };
      return unlockNewBadges(next);
    });
  }, []);

  const reviewVocab = useCallback((id: string, quality: ReviewQuality) => {
    setState((prev) => {
      const updated = prev.vocab.map((v) => (v.id === id ? applySM2(v, quality) : v));
      const nextVocabScore = Math.min(98, prev.skills.vocabulary + (quality >= 3 ? 1 : 0));
      const nextSkills = { ...prev.skills, vocabulary: nextVocabScore };
      const next: UserState = {
        ...prev,
        vocab: updated,
        skills: nextSkills,
        weakestSkill: computeWeakest(nextSkills),
        streakDays: computeNextStreak(prev.lastActiveDate, prev.streakDays),
        lastActiveDate: new Date().toISOString(),
        weeklySnapshots: syncLatestSnapshot(prev.weeklySnapshots, nextSkills, 0),
        xp: prev.xp + (quality >= 3 ? 15 : 8),
      };
      return unlockNewBadges(next);
    });
  }, []);

  const saveNewVocabItem = useCallback((item: Omit<VocabItem, 'id' | 'repetitions' | 'intervalDays' | 'easeFactor' | 'dueDate'>) => {
    setState((prev) => {
      const exists = prev.vocab.some((v) => v.expression.toLowerCase() === item.expression.toLowerCase());
      if (exists) return prev;
      const created: VocabItem = {
        ...item,
        id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        repetitions: 0,
        intervalDays: 0,
        easeFactor: 2.5,
        dueDate: new Date().toISOString(),
      };
      return { ...prev, vocab: [created, ...prev.vocab], xp: prev.xp + 10 };
    });
  }, []);

  const completeGrammarLesson = useCallback((lessonId: string, title: string, correct: boolean) => {
    setState((prev) => {
      const rewardKey = `grammar:${lessonId}`;
      const existingKeys = prev.rewardedKeys || [];
      const alreadyRewarded = existingKeys.includes(rewardKey) || prev.completedGrammarIds.includes(lessonId);
      const completed = Array.from(new Set([...prev.completedGrammarIds, lessonId]));
      const nextGrammar = alreadyRewarded ? prev.skills.grammar : Math.min(98, prev.skills.grammar + (correct ? 2 : 0));
      const nextSkills = { ...prev.skills, grammar: nextGrammar };
      const xpGain = alreadyRewarded ? 0 : 30;
      const minutes = alreadyRewarded ? 0 : 3;
      const histItem: SessionHistoryItem = {
        id: `h-${Date.now()}`,
        date: new Date().toISOString(),
        minutes: minutes || 1,
        type: 'learn',
        title: alreadyRewarded ? `${title} (practice)` : title,
        score: correct ? 90 : 70,
        skill: 'Grammar',
      };
      return unlockNewBadges({
        ...prev,
        completedGrammarIds: completed,
        rewardedKeys: alreadyRewarded ? existingKeys : [...existingKeys, rewardKey],
        skills: nextSkills,
        weakestSkill: computeWeakest(nextSkills),
        streakDays: computeNextStreak(prev.lastActiveDate, prev.streakDays),
        lastActiveDate: new Date().toISOString(),
        xp: prev.xp + xpGain,
        totalMinutes: prev.totalMinutes + (alreadyRewarded ? 1 : 3),
        weeklyMinutes: prev.weeklyMinutes + (alreadyRewarded ? 1 : 3),
        weeklySnapshots: syncLatestSnapshot(prev.weeklySnapshots, nextSkills, alreadyRewarded ? 1 : 3),
        history: [histItem, ...prev.history].slice(0, 40),
      });
    });
  }, []);

  const completeDailySession = useCallback((dayNumber: number, minutes: number, themeTitle: string) => {
    setState((prev) => {
      const rewardKey = `daily:${dayNumber}`;
      const existingKeys = prev.rewardedKeys || [];
      const alreadyDone = prev.completedDays.includes(dayNumber) || existingKeys.includes(rewardKey);
      const completedDays = alreadyDone ? prev.completedDays : [...prev.completedDays, dayNumber];
      const nextDayIndex = Math.min(13, Math.max(prev.currentDayIndex, dayNumber));
      const nextStreak = computeNextStreak(prev.lastActiveDate, prev.streakDays);
      const xpGain = alreadyDone ? 0 : 120;
      const updatedSnapshots = syncLatestSnapshot(prev.weeklySnapshots, prev.skills, minutes);

      const histItem: SessionHistoryItem = {
        id: `h-${Date.now()}`,
        date: new Date().toISOString(),
        minutes,
        type: 'daily_session',
        title: alreadyDone ? `Day ${dayNumber}: ${themeTitle} (replay)` : `Day ${dayNumber}: ${themeTitle}`,
        skill: 'Speaking',
      };

      return unlockNewBadges({
        ...prev,
        completedDays,
        rewardedKeys: alreadyDone ? existingKeys : [...existingKeys, rewardKey],
        currentDayIndex: nextDayIndex,
        streakDays: nextStreak,
        lastActiveDate: new Date().toISOString(),
        xp: prev.xp + xpGain,
        totalMinutes: prev.totalMinutes + minutes,
        weeklyMinutes: prev.weeklyMinutes + minutes,
        weeklySnapshots: updatedSnapshots,
        history: [histItem, ...prev.history].slice(0, 40),
      });
    });
  }, []);

  const saveDiagnostic = useCallback((result: DiagnosticResult) => {
    setState((prev) => {
      const nextSkills = {
        speaking: result.speakingScore,
        listening: result.listeningScore,
        vocabulary: result.vocabularyScore,
        grammar: result.grammarScore,
        pronunciation: prev.skills.pronunciation,
      };
      return {
        ...prev,
        diagnostic: result,
        currentLevel: result.overallLevel,
        skills: nextSkills,
        weakestSkill: computeWeakest(nextSkills),
        personalFocusText: result.recommendedFocus,
        xp: prev.xp + 100,
        totalMinutes: prev.totalMinutes + 8,
        weeklyMinutes: prev.weeklyMinutes + 8,
        weeklySnapshots: syncLatestSnapshot(prev.weeklySnapshots, nextSkills, 8),
        streakDays: computeNextStreak(prev.lastActiveDate, prev.streakDays),
        lastActiveDate: new Date().toISOString(),
        history: [
          {
            id: `h-${Date.now()}`,
            date: new Date().toISOString(),
            minutes: 8,
            type: 'diagnostic',
            title: `Diagnostic Assessment (${result.overallLevel})`,
            score: Math.round(
              (result.speakingScore + result.listeningScore + result.vocabularyScore + result.grammarScore) / 4
            ),
            skill: 'Speaking',
          },
          ...prev.history,
        ],
      };
    });
  }, []);

  const logSimpleActivity = useCallback((minutes: number, xpGain: number) => {
    setState((prev) => ({
      ...prev,
      totalMinutes: prev.totalMinutes + minutes,
      weeklyMinutes: prev.weeklyMinutes + minutes,
      weeklySnapshots: syncLatestSnapshot(prev.weeklySnapshots, prev.skills, minutes),
      xp: prev.xp + xpGain,
    }));
  }, []);

  const exportBackup = useCallback(() => {
    downloadBackupJson(state);
  }, [state]);

  const importBackup = useCallback((incoming: Partial<UserState>) => {
    const merged = mergeState(incoming);
    setState(merged);
    void idbSetUserState(merged);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore quota error
    }
  }, []);

  const resetProgress = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    void idbClearUserState();
    setState(INITIAL_USER_STATE);
  }, []);

  return {
    state,
    storageBackend,
    updateProfile,
    updateVoicePrefs,
    toggleTheme,
    setDailyGoal,
    setPreferredAccent,
    recordSpeechReport,
    recordListeningCompletion,
    reviewVocab,
    saveNewVocabItem,
    completeGrammarLesson,
    completeDailySession,
    saveDiagnostic,
    logSimpleActivity,
    exportBackup,
    importBackup,
    resetProgress,
  };
}
