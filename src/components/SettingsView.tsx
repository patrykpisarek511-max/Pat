import React, { useState } from 'react';
import { Bell, Check, LogIn, LogOut, Plus, Trash2 } from 'lucide-react';
import type { ReminderRecord } from '../lib/firestore-service';
import { LIMITS } from '../shared/constants';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  avatarName: string;
  lightMode: boolean;
  voiceReply: boolean;
  webSearchEnabled: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  userDisplayName: string | null;
  reminders: ReminderRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onUpdateSettings: (updates: {
    avatarName?: string;
    lightMode?: boolean;
    voiceReply?: boolean;
    webSearchEnabled?: boolean;
  }) => Promise<void>;
  onAddReminder: (title: string, dueAt: string) => Promise<void>;
  onToggleReminder: (id: string, done: boolean) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onClearLocalCache: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  avatarName,
  lightMode,
  voiceReply,
  webSearchEnabled,
  isSignedIn,
  userEmail,
  userDisplayName,
  reminders,
  onSignIn,
  onSignOut,
  onUpdateSettings,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onClearLocalCache,
}) => {
  const [nameDraft, setNameDraft] = useState(avatarName);
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState('30');
  const [notificationState, setNotificationState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [cacheNotice, setCacheNotice] = useState(false);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const permission = await Notification.requestPermission();
    setNotificationState(permission);
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reminderTitle.trim();
    if (!clean) return;
    const mins = Math.min(Math.max(Number(reminderMinutes) || 30, 1), 43200);
    const dueAt = new Date(Date.now() + mins * 60 * 1000).toISOString();
    await onAddReminder(clean, dueAt);
    setReminderTitle('');
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameDraft.trim().slice(0, LIMITS.avatarNameMax);
    if (!clean) return;
    await onUpdateSettings({ avatarName: clean });
  };

  const handleClearCache = () => {
    onClearLocalCache();
    setCacheNotice(true);
    setTimeout(() => setCacheNotice(false), 2600);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 lg:px-10 lg:py-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[#EDF1FA]">
            Przypomnienia i ustawienia
          </h1>
          <p className="text-sm text-[#9BA6C1]">
            Zarządzaj kontem chmurowym, oszczędnym trybem dla Galaxy S24 Ultra oraz powiadomieniami.
          </p>
        </div>

        {/* Account & Install */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#10141F] p-5 space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#EDF1FA]">Synchronizacja w chmurze</h2>
              <p className="text-xs text-[#9BA6C1]">
                {isSignedIn
                  ? `${userDisplayName || 'Zalogowano'}${userEmail ? ` · ${userEmail}` : ''}`
                  : 'Tryb lokalny — zaloguj się przez Google, aby zapisywać pamięć i rozmowy w chmurze.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <PWAInstallButton compact />
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    void onSignOut();
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl border border-white/[0.12] bg-[#161C2C] px-4 text-xs font-medium text-[#EDF1FA] hover:bg-[#1E263B] transition-colors"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Wyloguj</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void onSignIn();
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white hover:bg-indigo-400 transition-colors"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Zaloguj przez Google</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Reminders */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#10141F] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#EDF1FA]">Przypomnienia</h2>
              <p className="text-xs text-[#9BA6C1]">
                Powiadomienia działają, gdy aplikacja jest otwarta lub uruchomiona w tle.
              </p>
            </div>
            {notificationState === 'default' && (
              <button
                type="button"
                onClick={() => {
                  void handleRequestNotifications();
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-3 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>Włącz powiadomienia</span>
              </button>
            )}
            {notificationState === 'granted' && (
              <span className="text-xs text-indigo-300">Powiadomienia aktywne</span>
            )}
          </div>

          <form onSubmit={handleAddReminder} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              maxLength={LIMITS.reminderTitleMax}
              value={reminderTitle}
              onChange={(e) => setReminderTitle(e.target.value)}
              placeholder="Np. Zadzwonić do mechanika"
              className="min-h-[44px] flex-1 rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3.5 text-sm text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
            />
            <select
              value={reminderMinutes}
              onChange={(e) => setReminderMinutes(e.target.value)}
              aria-label="Za ile minut"
              className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3 text-xs text-[#EDF1FA]"
            >
              <option value="5">Za 5 min</option>
              <option value="15">Za 15 min</option>
              <option value="30">Za 30 min</option>
              <option value="60">Za 1 godz.</option>
              <option value="180">Za 3 godz.</option>
              <option value="1440">Jutro</option>
            </select>
            <button
              type="submit"
              disabled={!reminderTitle.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-40 transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Dodaj</span>
            </button>
          </form>

          {reminders.length > 0 && (
            <div className="divide-y divide-white/[0.06]">
              {reminders.map((rem) => (
                <div key={rem.id} className="flex items-center justify-between gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      void onToggleReminder(rem.id, !rem.done);
                    }}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        rem.done
                          ? 'border-indigo-400 bg-indigo-500 text-white'
                          : 'border-white/25 bg-transparent'
                      }`}
                    >
                      {rem.done && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`truncate text-sm ${
                          rem.done ? 'text-[#7D88A3] line-through' : 'text-[#EDF1FA]'
                        }`}
                      >
                        {rem.title}
                      </div>
                      <div className="text-xs text-[#9BA6C1] tabular-nums">
                        {new Date(rem.dueAt).toLocaleString('pl-PL', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteReminder(rem.id);
                    }}
                    aria-label={`Usuń przypomnienie ${rem.title}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9BA6C1] hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Assistant preferences */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#10141F] divide-y divide-white/[0.06]">
          <form onSubmit={handleSaveName} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-[#EDF1FA]">Imię asystenta</div>
              <div className="text-xs text-[#9BA6C1]">Widoczne w nagłówku i używane w rozmowie.</div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={LIMITS.avatarNameMax}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="min-h-[42px] w-40 rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3 text-sm text-[#EDF1FA] focus:border-indigo-400 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-indigo-500 px-3.5 text-xs font-medium text-white hover:bg-indigo-400 transition-colors"
              >
                Zapisz
              </button>
            </div>
          </form>

          <ToggleRow
            title="Lekki tryb dla telefonu"
            description="Ogranicza animacje i utrzymuje małą pamięć podręczną wiadomości, aby nie obciążać RAM i baterii."
            checked={lightMode}
            onToggle={() => {
              void onUpdateSettings({ lightMode: !lightMode });
            }}
          />

          <ToggleRow
            title="Wyszukiwanie aktualnej wiedzy"
            description="Pozwala asystentowi sprawdzać bieżące informacje w internecie i podawać źródła."
            checked={webSearchEnabled}
            onToggle={() => {
              void onUpdateSettings({ webSearchEnabled: !webSearchEnabled });
            }}
          />

          <ToggleRow
            title="Automatyczny głos odpowiedzi"
            description="Asystent sam odczytuje każdą nową odpowiedź na głos w wybranym języku."
            checked={voiceReply}
            onToggle={() => {
              void onUpdateSettings({ voiceReply: !voiceReply });
            }}
          />

          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-[#EDF1FA]">Pamięć podręczna przeglądarki</div>
              <div className="text-xs text-[#9BA6C1]">
                {cacheNotice
                  ? 'Wyczyszczono lokalną pamięć podręczną.'
                  : 'Zwalnia lokalne dane tymczasowe bez usuwania danych z chmury.'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearCache}
              className="min-h-[42px] whitespace-nowrap rounded-xl border border-white/[0.12] bg-[#161C2C] px-4 text-xs font-medium text-[#EDF1FA] hover:bg-[#1E263B] transition-colors"
            >
              Wyczyść pamięć podręczną
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ title, description, checked, onToggle }) => (
  <div className="flex items-center justify-between gap-4 p-5">
    <div className="space-y-0.5">
      <div className="text-sm font-medium text-[#EDF1FA]">{title}</div>
      <div className="text-xs text-[#9BA6C1] max-w-lg">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-indigo-500' : 'bg-white/15'
      }`}
    >
      <span
        className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);
