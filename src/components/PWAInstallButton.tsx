import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'menu') {
      return (
        <button
          type="button"
          data-testid="pwa-install-btn"
          onClick={() => {
            void install();
          }}
          className="w-full rounded-lg px-4 py-2.5 text-sm font-bold bg-[#065f46] hover:bg-[#047857] border border-[#34d399]/70 text-[#ecfdf5] flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Download className="w-4 h-4 text-[#6ee7b7]" aria-hidden="true" />
          <span>Instalar GOH en este dispositivo</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => {
          void install();
        }}
        aria-label="Instalar GOH como aplicación"
        className="pointer-events-auto flex h-9 sm:h-10 items-center gap-1.5 rounded-lg bg-[#065f46] hover:bg-[#047857] border border-[#34d399]/75 px-2.5 sm:px-3 text-xs font-bold text-[#ecfdf5] shadow-md cursor-pointer whitespace-nowrap transition-colors"
      >
        <Download className="w-4 h-4 text-[#6ee7b7]" aria-hidden="true" />
        <span>Instalar GOH</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'menu' ? (
          <button
            type="button"
            data-testid="pwa-ios-install-btn"
            onClick={() => setShowIOSGuide(true)}
            className="w-full rounded-lg px-4 py-2.5 text-sm font-bold bg-[#142336] hover:bg-[#1c314b] border border-[#38bdf8]/55 text-[#e0f2fe] flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Smartphone className="w-4 h-4 text-[#38bdf8]" aria-hidden="true" />
            <span>Instalar GOH en iPhone / iPad</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="pwa-ios-install-btn"
            onClick={() => setShowIOSGuide(true)}
            aria-label="Ver cómo instalar GOH en iPhone o iPad"
            className="pointer-events-auto flex h-9 sm:h-10 items-center gap-1.5 rounded-lg bg-[#142336] hover:bg-[#1c314b] border border-[#38bdf8]/55 px-2.5 sm:px-3 text-xs font-bold text-[#e0f2fe] shadow-md cursor-pointer whitespace-nowrap transition-colors"
          >
            <Smartphone className="w-4 h-4 text-[#38bdf8]" aria-hidden="true" />
            <span>Instalar</span>
          </button>
        )}

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-4 pointer-events-auto">
            <div className="bastion-panel w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-xl p-4 sm:p-5 text-[#f5efe6] shadow-2xl">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#fbf5e8]">
                    Instalar GOH en iPhone / iPad
                  </h3>
                  <p className="text-xs text-[#b8ae9c]">
                    Ábrelo a pantalla completa y juega incluso sin internet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="bastion-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs text-[#e7decb]">
                <div className="rounded-lg bg-[#151c26] border border-white/10 p-3 flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#38bdf8] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold text-[#fbf5e8]">1. Toca el botón Compartir</div>
                    <div className="text-[#b8ae9c] mt-0.5">
                      Está en la barra inferior de Safari (el cuadrado con una flecha hacia arriba).
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-[#151c26] border border-white/10 p-3 flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-[#f0c76e] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold text-[#fbf5e8]">2. Toca «Añadir a pantalla de inicio»</div>
                    <div className="text-[#b8ae9c] mt-0.5">
                      Confirma con <strong>Añadir</strong> y el ícono de <strong>GOH</strong> quedará listo en tu pantalla.
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="bastion-btn-primary mt-4 w-full rounded-lg py-2.5 text-xs font-bold cursor-pointer"
              >
                ¡Entendido!
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
