import { useEffect, useState } from 'react';
import { RotateCw, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      data-testid="offline-indicator"
      className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-lg bg-[#78350f]/95 border border-[#fbbf24]/70 px-3 py-1.5 text-xs font-bold text-[#fef3c7] shadow-lg pointer-events-none"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#fde68a]" aria-hidden="true" />
      <span>Modo Sin Conexión — Caché local</span>
    </div>
  );
}

interface LandscapeHintBannerProps {
  active: boolean;
}

export function LandscapeHintBanner({ active }: LandscapeHintBannerProps) {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth * 1.08 && window.innerWidth < 768;
      setIsPortraitMobile(portrait);
      if (!portrait) {
        setDismissed(false);
      }
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  if (!active || !isPortraitMobile || dismissed) {
    return null;
  }

  return (
    <div
      data-testid="landscape-hint-banner"
      className="fixed top-[186px] left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-2 rounded-full bg-[#111722]/95 border border-[#f0c76e]/60 px-3 py-1.5 text-[11px] font-bold text-[#fef3c7] shadow-xl max-w-[92vw]"
    >
      <RotateCw className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
      <span className="truncate">Gira el celular en horizontal para ver mejor el mapa</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Cerrar sugerencia de pantalla horizontal"
        className="ml-0.5 rounded-full p-0.5 text-[#cbd5e1] hover:text-white cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
