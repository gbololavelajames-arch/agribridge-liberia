import { useEffect, useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall.ts';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled || !isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      aria-label="Install AgriBridge Liberia app"
      className={`inline-flex items-center gap-1.5 rounded-lg border border-[#16834B]/40 bg-[#F8F7F0] text-[#123B2A] hover:bg-[#EAEFE7] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16834B] ${
        compact ? 'px-3 py-2 text-xs min-h-[40px]' : 'px-3.5 py-2 text-xs min-h-[40px]'
      }`}
    >
      <Download className="w-3.5 h-3.5 text-[#16834B]" />
      <span>Install App</span>
    </button>
  );
}

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      className="bg-[#202B27] text-[#F8F7F0] border-b border-[#E5AD42]/40 px-4 py-2 text-xs flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E5AD42] shrink-0" />
      <span>You are currently offline. Cached agricultural pages remain available.</span>
    </div>
  );
}
