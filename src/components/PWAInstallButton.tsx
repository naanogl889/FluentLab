import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4567F5] hover:bg-[#3454E0] text-white font-bold cursor-pointer btn-press ${
          compact ? 'min-h-[34px] px-3 text-[11px]' : 'min-h-[40px] px-4 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Install offline app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#192142] text-[#151B35] dark:text-white font-bold cursor-pointer btn-press ${
            compact ? 'min-h-[34px] px-3 text-[11px]' : 'min-h-[40px] px-4 text-xs'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-[#4567F5]" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#141A33] p-6 shadow-xl space-y-3 border border-slate-200/80 dark:border-white/10">
              <h3 className="font-display text-lg font-bold text-[#151B35] dark:text-white">
                Install Fluent Lab on iPhone / iPad
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
                <br />
                3. Fluent Lab opens full-screen and works offline at €0.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-[#151B35] dark:bg-[#C7F36B] text-white dark:text-[#151B35] text-xs font-bold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
