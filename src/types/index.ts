export type NavTab = 'home' | 'learn' | 'speak' | 'listen' | 'progress';

export type CEFRLevel = 'B2' | 'B2+' | 'C1' | 'C1+' | 'C2';

export type EnglishAccent =
  | 'British English'
  | 'American English'
  | 'Australian English'
  | 'Irish English'
  | 'Scottish English';

export type SessionDuration = 10 | 15 | 20;

export type VocabCategory =
  | 'Advanced Vocabulary'
  | 'Collocations'
  | 'Phrasal Verbs'
  | 'Idioms'
  | 'Discourse Markers'
  | 'Linking Expressions'
  | 'Academic English'
  | 'Business English'
  | 'Informal English'
  | 'Natural Responses';

export interface VocabItem {
  id: string;
  expression: string;
  meaningEs: string;
  explanationEn: string;
  example: string;
  contextNote: string;
  category: VocabCategory;
  level: CEFRLevel;
  register: 'formal' | 'neutral' | 'informal';
  productionPrompt: string;
  // SM-2 state
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueDate: string; // ISO date string
  lastReviewed?: string;
  mastered?: boolean;
}

export interface GrammarLesson {
  id: string;
  title: string;
  category: string;
  level: CEFRLevel;
  briefExplanation: string;
  spanishContrast: string;
  naturalExamples: Array<{ sentence: string; note: string }>;
  contextExercise: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
  productionPrompt: string;
  oralApplicationPrompt: string;
  completed?: boolean;
}

export interface SpeakingChallenge {
  id: string;
  title: string;
  category: string;
  level: CEFRLevel;
  prompt: string;
  prepSeconds: number;
  speakSeconds: number;
  targetExpressions: string[];
  guidingAngles: string[];
  completedCount?: number;
}

export interface RoleplayScenario {
  id: string;
  title: string;
  setting: string;
  accent: EnglishAccent;
  level: CEFRLevel;
  userRole: string;
  aiRole: string;
  objective: string;
  openingLine: string;
  usefulPhrases: string[];
}

export interface ShadowingClip {
  id: string;
  title: string;
  accent: EnglishAccent;
  level: CEFRLevel;
  register: 'formal' | 'neutral' | 'informal';
  transcript: string;
  stressMarks: string;
  connectedSpeechNotes: string[];
  spanishTip: string;
}

export interface ListeningQuestion {
  id: string;
  stage: 'first' | 'second';
  type:
    | 'Gist'
    | 'Detail'
    | 'Inference'
    | 'Speaker Intention'
    | 'Attitude & Tone'
    | 'Paraphrasing'
    | 'Missing Info'
    | 'Natural Expressions';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ListeningLine {
  speaker: string;
  text: string;
  spanishTranslation: string;
  style: string;
  voice: string;
}

export interface ListeningExercise {
  id: string;
  title: string;
  format:
    | 'Podcast'
    | 'Interview'
    | 'Native Conversation'
    | 'News Report'
    | 'Business Meeting'
    | 'University Lecture'
    | 'Debate'
    | 'Storytelling';
  accent: EnglishAccent;
  level: CEFRLevel;
  register: 'formal' | 'neutral' | 'informal';
  durationLabel: string;
  summaryContext: string;
  lines: ListeningLine[];
  questions: ListeningQuestion[];
  connectedSpeechAnalysis: Array<{ phrase: string; spokenForm: string; explanation: string }>;
  difficultExpressions: Array<{ expression: string; meaningEs: string; note: string }>;
  finalShadowLineIndex: number;
}

export interface SpeechAnalysisReport {
  id?: string;
  mode: string;
  prompt: string;
  overallScore: number;
  estimatedLevel: string;
  scores: {
    fluency: number;
    pronunciation: number | null;
    grammar: number;
    vocabulary: number;
    coherence: number;
  };
  pronunciationAvailable: boolean;
  pronunciationNotes?: string;
  whatYouDidWell: string;
  mainMistakes: Array<{
    category: string;
    isMistake?: boolean;
    whatYouSaid: string;
    better: string;
    explanation: string;
    moreNatural?: string;
    example?: string;
    practiceExercise?: {
      prompt: string;
      expected: string;
      hint?: string;
    };
  }>;
  soundMoreNatural: Array<{
    insteadOf: string;
    tryThis: string;
    registerNote: string;
  }>;
  newExpressions: Array<{
    expression: string;
    meaningEs: string;
    example: string;
  }>;
  fillerWordsDetected?: string[];
  repeatedWords?: Array<{ word: string; count: number; alternatives: string[] }>;
  evaluationSource?: 'local-rules' | 'local-model';
  limitationsNote?: string;
  mainFocusForTomorrow: string;
  wordsPerMinute: number | null;
  wordCount: number;
  durationSeconds: number;
  transcript: string;
  analyzedAt: string;
}

export interface DailyPlanDay {
  day: number;
  title: string;
  theme: string;
  focusSkill: 'Speaking' | 'Listening' | 'Vocabulary' | 'Grammar & Fluency';
  focusNote: string;
  listeningId: string;
  speakingChallengeId: string;
  roleplayId: string;
  grammarId: string;
  vocabIds: string[];
}

export interface SkillScores {
  speaking: number;
  listening: number;
  vocabulary: number;
  grammar: number;
  pronunciation: number | null;
}

export interface SessionHistoryItem {
  id: string;
  date: string;
  minutes: number;
  type: 'daily_session' | 'speaking' | 'listening' | 'learn' | 'diagnostic';
  title: string;
  score?: number;
  skill: 'Speaking' | 'Listening' | 'Vocabulary' | 'Grammar';
}

export interface WeeklySnapshot {
  label: string;
  speaking: number;
  listening: number;
  vocabulary: number;
  grammar: number;
  minutes: number;
}

export interface DiagnosticResult {
  completedAt: string;
  overallLevel: CEFRLevel;
  speakingScore: number;
  listeningScore: number;
  vocabularyScore: number;
  grammarScore: number;
  weaknesses: string[];
  recommendedFocus: string;
}

export interface RecurringMistake {
  id: string;
  pattern: string;
  exampleBad: string;
  exampleBetter: string;
  explanation: string;
  count: number;
  lastSeen: string;
}

export interface VoicePreferences {
  selectedVoiceURI: string;
  speechRate: number;
  preferOnDeviceRecognition: boolean;
}

export interface UserState {
  name: string;
  nativeLanguage: string;
  currentLevel: CEFRLevel;
  targetLevel: CEFRLevel;
  dailyGoalMinutes: SessionDuration;
  preferredAccent: EnglishAccent;
  streakDays: number;
  lastActiveDate: string;
  xp: number;
  totalMinutes: number;
  conversationsCount: number;
  weeklyMinutes: number;
  currentDayIndex: number; // 0..13
  completedDays: number[];
  completedListeningIds: string[];
  completedGrammarIds: string[];
  diagnostic: DiagnosticResult | null;
  skills: SkillScores;
  weakestSkill: 'Speaking' | 'Listening' | 'Vocabulary' | 'Grammar';
  personalFocusText: string;
  learningObjectives?: string[];
  voicePrefs?: VoicePreferences;
  history: SessionHistoryItem[];
  weeklySnapshots: WeeklySnapshot[];
  speechReports: SpeechAnalysisReport[];
  recurringMistakes: RecurringMistake[];
  vocab: VocabItem[];
  unlockedBadges: string[];
  rewardedKeys?: string[];
  theme: 'light' | 'dark';
}
