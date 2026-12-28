import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Flame,
  Headphones,
  Home,
  Mic,
  Moon,
  Sun,
  Zap,
} from 'lucide-react';
import { type NavTab } from './types';
import { useUserStore } from './store/useUserStore';
import { HomeView } from './views/HomeView';
import { LearnView } from './views/LearnView';
import { SpeakView } from './views/SpeakView';
import { ListenView } from './views/ListenView';
import { ProgressView } from './views/ProgressView';
import { DailySessionRunner } from './components/DailySessionRunner';
import { DiagnosticModal } from './components/DiagnosticModal';
import { FluentLogo } from './components/FluentLogo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: Array<{ id: NavTab; num: string; label: string; icon: typeof Home; accentText: string; activeBg: string }> = [
  { id: 'home', num: '01', label: 'Home', icon: Home, accentText: 'text-[#4567F5] dark:text-[#86A0FF]', activeBg: 'bg-[#EBF0FF] dark:bg-[#1E2A5C]' },
  { id: 'learn', num: '02', label: 'Learn', icon: BookOpen, accentText: 'text-[#3B6200] dark:text-[#C7F36B]', activeBg: 'bg-[#F0FBD4] dark:bg-[#273818]' },
  { id: 'speak', num: '03', label: 'Speak', icon: Mic, accentText: 'text-[#6A4DF2] dark:text-[#B5A4FF]', activeBg: 'bg-[#EFEDFF] dark:bg-[#282057]' },
  { id: 'listen', num: '04', label: 'Listen', icon: Headphones, accentText: 'text-[#4567F5] dark:text-[#86A0FF]', activeBg: 'bg-[#EBF0FF] dark:bg-[#1E2A5C]' },
  { id: 'progress', num: '05', label: 'Progress', icon: BarChart3, accentText: 'text-[#E15A44] dark:text-[#FF9E8D]', activeBg: 'bg-[#FFF1EE] dark:bg-[#3A1F24]' },
];

export default function App() {
  const store = useUserStore();
  const { state } = store;

  const [tab, setTab] = useState<NavTab>('home');
  const [speakSubMode, setSpeakSubMode] = useState<string | undefined>(undefined);
  const [inDailySession, setInDailySession] = useState(false);
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const [xpToast, setXpToast] = useState<{ id: number; amount: number } | null>(null);
  const prevXpRef = useRef<number>(state.xp);

  useEffect(() => {
    const delta = state.xp - prevXpRef.current;
    prevXpRef.current = state.xp;
    if (delta > 0 && delta < 500) {
      const id = Date.now();
      setXpToast({ id, amount: delta });
      const timer = window.setTimeout(() => {
        setXpToast((cur) => (cur?.id === id ? null : cur));
      }, 2450);
      return () => window.clearTimeout(timer);
    }
  }, [state.xp]);

  const handleNavigate = (nextTab: NavTab, subMode?: string) => {
    setInDailySession(false);
    setTab(nextTab);
    if (nextTab === 'speak') setSpeakSubMode(subMode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex bg-[#F7F8FC] dark:bg-[#0D1124] text-[#151B35] dark:text-[#F4F5FB] overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col justify-between w-64 shrink-0 sticky top-0 h-screen border-r border-slate-200/80 dark:border-white/8 bg-white dark:bg-[#111730] px-5 py-6">
        <div className="space-y-8">
          <button
            onClick={() => handleNavigate('home')}
            className="px-1 text-left cursor-pointer"
          >
            <FluentLogo size="md" />
          </button>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {NAV_ITEMS.map(({ id, num, label, icon: Icon }) => {
              const active = !inDailySession && tab === id;
              return (
                <button
                  key={id}
                  onClick={() => handleNavigate(id)}
                  className={`w-full min-h-[48px] px-3.5 rounded-full flex items-center gap-3 text-sm font-semibold transition-all cursor-pointer btn-press ${
                    active
                      ? 'bg-[#151B35] text-white dark:bg-[#C7F36B] dark:text-[#151B35]'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-[#151B35] dark:hover:text-white'
                  }`}
                >
                  <span className={`font-mono text-[10px] font-semibold ${active ? 'text-[#C7F36B] dark:text-[#151B35]' : 'text-slate-400'}`}>{num}</span>
                  <Icon className="w-[19px] h-[19px] shrink-0" strokeWidth={active ? 2.3 : 1.9} />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile & Theme Card */}
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#151B35] text-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold">{state.name}</span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FF8A75] tabular-nums">
                <Flame className={`w-3.5 h-3.5 fill-[#FF8A75] ${state.streakDays >= 3 ? 'animate-streak-pulse' : ''}`} /> {state.streakDays}d
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
              <span>Level {state.currentLevel}</span>
              <span className="text-[#C7F36B] font-semibold">{state.xp} XP</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4567F5] via-[#8067F8] to-[#C7F36B]"
                style={{ width: `${Math.min(100, Math.round((state.xp % 1000) / 10))}%` }}
              />
            </div>
          </div>

          <PWAInstallButton compact />

          <button
            onClick={store.toggleTheme}
            className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {state.theme === 'dark' ? <Sun className="w-4 h-4 text-[#C7F36B]" /> : <Moon className="w-4 h-4 text-[#4567F5]" />}
            {state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 h-[54px] px-4 border-b border-slate-200/70 dark:border-white/8 bg-[#F7F8FC]/92 dark:bg-[#0D1124]/92 backdrop-blur-lg flex items-center justify-between gap-2">
          <button onClick={() => handleNavigate('home')} className="cursor-pointer shrink-0">
            <FluentLogo size="sm" />
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold text-[#151B35] dark:text-white inline-flex items-center gap-1 tabular-nums">
              <Flame className={`w-3.5 h-3.5 text-[#FF8A75] fill-[#FF8A75] ${state.streakDays >= 3 ? 'animate-streak-pulse' : ''}`} />
              {state.streakDays}
            </span>
            <span className="text-[11px] font-bold text-[#4567F5] dark:text-[#86A0FF] bg-[#EBF0FF] dark:bg-[#1E2A5C] px-2 py-0.5 rounded-lg tabular-nums">
              {state.currentLevel}
            </span>
            <button
              onClick={store.toggleTheme}
              className="w-9 h-9 rounded-xl bg-white dark:bg-[#192142] border border-slate-200/70 dark:border-white/10 flex items-center justify-center cursor-pointer btn-press"
              aria-label="Toggle theme"
            >
              {state.theme === 'dark' ? <Sun className="w-4 h-4 text-[#C7F36B]" /> : <Moon className="w-4 h-4 text-[#4567F5]" />}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace with guaranteed bottom-nav clearance */}
        <main className="flex-1 w-full min-w-0 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-10 pt-4 sm:pt-6 lg:pt-9 pb-nav-safe">
          {inDailySession ? (
            <DailySessionRunner
              state={state}
              onExit={() => setInDailySession(false)}
              onFinishSession={(dayNum, mins, title) => {
                store.completeDailySession(dayNum, mins, title);
                setInDailySession(false);
                setTab('home');
              }}
              onSaveReport={store.recordSpeechReport}
              onSaveExpression={store.saveNewVocabItem}
            />
          ) : (
            <>
              {tab === 'home' && (
                <HomeView
                  state={state}
                  onStartDailySession={() => {
                    setInDailySession(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenDiagnostic={() => setShowDiagnostic(true)}
                  onChangeDuration={store.setDailyGoal}
                  onNavigate={handleNavigate}
                />
              )}
              {tab === 'learn' && (
                <LearnView
                  state={state}
                  onReviewVocab={store.reviewVocab}
                  onCompleteGrammar={store.completeGrammarLesson}
                />
              )}
              {tab === 'speak' && (
                <SpeakView
                  state={state}
                  initialMode={speakSubMode}
                  onSaveReport={store.recordSpeechReport}
                  onSaveExpression={store.saveNewVocabItem}
                  onChangeAccent={store.setPreferredAccent}
                  onUpdateVoicePrefs={store.updateVoicePrefs}
                />
              )}
              {tab === 'listen' && (
                <ListenView
                  state={state}
                  onComplete={store.recordListeningCompletion}
                  onSaveExpression={store.saveNewVocabItem}
                  onUpdateVoicePrefs={store.updateVoicePrefs}
                />
              )}
              {tab === 'progress' && (
                <ProgressView
                  state={state}
                  storageBackend={store.storageBackend}
                  onUpdateProfile={store.updateProfile}
                  onUpdateVoicePrefs={store.updateVoicePrefs}
                  onToggleTheme={store.toggleTheme}
                  onExportBackup={store.exportBackup}
                  onImportBackup={store.importBackup}
                  onResetProgress={store.resetProgress}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Transient XP Reward Toast */}
      {xpToast && (
        <div
          key={xpToast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] lg:bottom-8 left-1/2 z-50 pointer-events-none animate-xp-toast"
        >
          <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#151B35] text-[#C7F36B] font-mono text-xs font-bold shadow-xl border border-[#C7F36B]/30">
            <Zap className="w-3.5 h-3.5 fill-[#C7F36B]" />
            +{xpToast.amount} XP earned
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/96 dark:bg-[#111730]/96 backdrop-blur-xl border-t border-slate-200/80 dark:border-white/8 pb-safe shadow-[0_-4px_20px_rgba(21,27,53,0.07)]"
      >
        <div className="grid grid-cols-5 h-[60px] items-center px-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon, accentText, activeBg }) => {
            const active = !inDailySession && tab === id;
            return (
              <button
                key={id}
                onClick={() => handleNavigate(id)}
                className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer btn-press"
              >
                <div
                  className={`px-3 py-1 rounded-xl transition-all ${
                    active ? 'bg-[#C7F36B] text-[#151B35]' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 1.8} />
                </div>
                <span
                  className={`text-[10px] font-semibold tracking-tight leading-none ${
                    active ? 'text-[#151B35] dark:text-[#C7F36B]' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline status indicator */}
      <OfflineIndicator />

      {/* Diagnostic Modal */}
      {showDiagnostic && (
        <DiagnosticModal
          onClose={() => setShowDiagnostic(false)}
          onComplete={(res) => store.saveDiagnostic(res)}
        />
      )}
    </div>
  );
}
