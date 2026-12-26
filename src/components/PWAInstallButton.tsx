import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-medium transition-colors ${
          compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{compact ? 'Zainstaluj' : 'Zainstaluj na telefonie'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-white/[0.14] bg-[#141927] hover:bg-[#1B2235] text-[#EDF1FA] font-medium transition-colors ${
            compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
          }`}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Dodaj do ekranu</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl bg-[#111624] border border-white/[0.1] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#EDF1FA]">Instalacja na iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Zamknij"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9BA6C1] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-sm text-[#9BA6C1] leading-relaxed">
                1. Kliknij ikonę <strong className="text-[#EDF1FA]">Udostępnij</strong> w pasku Safari.
                <br />
                2. Wybierz <strong className="text-[#EDF1FA]">Do ekranu początkowego</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-medium text-white"
              >
                Zamknij
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
