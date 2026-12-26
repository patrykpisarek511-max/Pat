import React, { useState } from 'react';
import { ArrowRight, Check, Volume2 } from 'lucide-react';
import { resolveSpeechLang, WORLD_LANGUAGES } from '../shared/constants';

interface LanguagesViewProps {
  language: string;
  onChangeLanguage: (code: string) => void;
  ttsSupported: boolean;
  onSpeak: (text: string, lang: string, id: string) => void;
}

export const LanguagesView: React.FC<LanguagesViewProps> = ({
  language,
  onChangeLanguage,
  ttsSupported,
  onSpeak,
}) => {
  const [customLang, setCustomLang] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [targetLang, setTargetLang] = useState('English');
  const [translated, setTranslated] = useState('');
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  const filteredLanguages = WORLD_LANGUAGES.filter((item) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      item.label.toLowerCase().includes(q) ||
      item.native.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q)
    );
  });

  const handleApplyCustomLang = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customLang.trim().slice(0, 64);
    if (!clean) return;
    onChangeLanguage(clean);
    setCustomLang('');
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceText.trim() || translating) return;
    setTranslating(true);
    setTranslateError(null);
    setTranslated('');
    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText.trim(),
          targetLanguage: targetLang.trim() || 'Polski',
        }),
      });
      const data = (await response.json()) as { translation?: string; error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Błąd tłumaczenia.');
      }
      setTranslated(data.translation ?? '');
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Nie udało się przetłumaczyć tekstu.');
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 lg:px-10 lg:py-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[#EDF1FA]">
            Języki świata i tłumacz
          </h1>
          <p className="text-sm text-[#9BA6C1]">
            Asystent mówi po polsku oraz płynnie w każdym języku świata — możesz też wpisać dowolny
            język lub dialekt ręcznie.
          </p>
        </div>

        {/* Live translator */}
        <form
          onSubmit={handleTranslate}
          className="rounded-2xl border border-white/[0.08] bg-[#10141F] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#EDF1FA]">Szybki tłumacz</h2>
            <input
              type="text"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              placeholder="Język docelowy (np. Japanese, Polski)"
              className="min-h-[40px] w-full sm:w-64 rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3 text-xs text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <textarea
            rows={3}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Wpisz tekst w dowolnym języku do natychmiastowego przetłumaczenia…"
            className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3.5 py-2.5 text-sm text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#9BA6C1]">
              Dowolny język źródłowy wykrywany automatycznie
            </span>
            <button
              type="submit"
              disabled={!sourceText.trim() || translating}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-40 transition-colors"
            >
              <span>{translating ? 'Tłumaczę…' : 'Przetłumacz'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {translateError && (
            <p className="text-xs text-rose-300">{translateError}</p>
          )}

          {translated && (
            <div className="rounded-xl border border-indigo-400/25 bg-[#0B0E17] p-3.5 space-y-2">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#EDF1FA]">
                {translated}
              </p>
              {ttsSupported && (
                <button
                  type="button"
                  onClick={() => onSpeak(translated, resolveSpeechLang(language), 'translator')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Odsłuchaj</span>
                </button>
              )}
            </div>
          )}
        </form>

        {/* Active assistant language picker */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-[#EDF1FA]">Język rozmów z asystentem</h2>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Szukaj języka…"
              className="min-h-[42px] w-full sm:w-64 rounded-xl border border-white/[0.1] bg-[#10141F] px-3.5 text-sm text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <form onSubmit={handleApplyCustomLang} className="flex gap-2">
            <input
              type="text"
              value={customLang}
              onChange={(e) => setCustomLang(e.target.value)}
              placeholder="Inny język lub dialekt (np. Kaszubski, Català, Klingon)…"
              className="min-h-[44px] flex-1 rounded-xl border border-white/[0.1] bg-[#10141F] px-3.5 text-sm text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!customLang.trim()}
              className="min-h-[44px] whitespace-nowrap rounded-xl border border-white/[0.12] bg-[#151B2B] px-4 text-xs font-medium text-[#EDF1FA] hover:bg-[#1E263B] disabled:opacity-40 transition-colors"
            >
              Ustaw
            </button>
          </form>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLanguages.map((item) => {
              const selected = language === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onChangeLanguage(item.code)}
                  className={`flex min-h-[54px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    selected
                      ? 'border-indigo-400/60 bg-indigo-500/15 text-white'
                      : 'border-white/[0.07] bg-[#10141F] text-[#DCE4F7] hover:bg-[#161C2C]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{item.label}</div>
                    <div className="truncate text-xs text-[#9BA6C1]">{item.native}</div>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-indigo-300" />}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
