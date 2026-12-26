import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(4.6rem+env(safe-area-inset-bottom,0px))] lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-2xl bg-[#151B35] border border-[#C7F36B]/40 px-3.5 py-2 text-[11px] font-bold text-[#C7F36B] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5" />
      Offline mode — IndexedDB & local tutor active (€0)
    </div>
  );
}
