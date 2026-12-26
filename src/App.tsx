import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BookOpen,
  Globe,
  LogIn,
  MessageSquare,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { ChatView } from './components/ChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguagesView } from './components/LanguagesView';
import { MemoryView } from './components/MemoryView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { ShadowAvatar } from './components/ShadowAvatar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSpeech } from './hooks/useSpeech';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  addMemory,
  addMessage,
  addReminder,
  createConversation,
  ensureUserProfile,
  listConversations,
  listMemories,
  listMessages,
  listReminders,
  removeConversation,
  removeMemory,
  removeReminder,
  toggleReminder,
  updateConversationMeta,
  updateMemory,
  updateUserProfile,
  type ConversationRecord,
  type MemoryRecord,
  type MessageRecord,
  type ReminderRecord,
} from './lib/firestore-service';
import type { CompressedImage } from './lib/image-utils';
import {
  resolveLanguageLabel,
  resolveSpeechLang,
  type AvatarMood,
  type MemoryCategory,
  type SourceCitation,
} from './shared/constants';

type AppTab = 'chat' | 'memory' | 'languages' | 'settings';

const LOCAL_KEYS = {
  settings: 'arise_local_settings_v1',
  memories: 'arise_local_memories_v1',
  conversations: 'arise_local_conversations_v1',
  messages: 'arise_local_messages_v1',
  reminders: 'arise_local_reminders_v1',
} as const;

interface LocalSettings {
  avatarName: string;
  language: string;
  lightMode: boolean;
  voiceReply: boolean;
  webSearchEnabled: boolean;
}

const DEFAULT_SETTINGS: LocalSettings = {
  avatarName: 'Vesper',
  language: 'pl',
  lightMode: true,
  voiceReply: false,
  webSearchEnabled: true,
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function localId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function AriseApp() {
  const isOnline = useOnlineStatus();
  const speech = useSpeech();

  const [tab, setTab] = useState<AppTab>('chat');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [settings, setSettings] = useState<LocalSettings>(() =>
    readLocal<LocalSettings>(LOCAL_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [memories, setMemories] = useState<MemoryRecord[]>(() =>
    readLocal<MemoryRecord[]>(LOCAL_KEYS.memories, [])
  );
  const [conversations, setConversations] = useState<ConversationRecord[]>(() =>
    readLocal<ConversationRecord[]>(LOCAL_KEYS.conversations, [])
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>(() =>
    readLocal<ReminderRecord[]>(LOCAL_KEYS.reminders, [])
  );

  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dueToast, setDueToast] = useState<string | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const avatarMood: AvatarMood = isSending
    ? 'thinking'
    : speech.isSpeaking
      ? 'speaking'
      : 'idle';

  // Startup Firestore connection check
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load cloud data when signed in
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      const localConvs = readLocal<ConversationRecord[]>(LOCAL_KEYS.conversations, []);
      setConversations(localConvs);
      setMemories(readLocal<MemoryRecord[]>(LOCAL_KEYS.memories, []));
      setReminders(readLocal<ReminderRecord[]>(LOCAL_KEYS.reminders, []));
      setSettings(readLocal<LocalSettings>(LOCAL_KEYS.settings, DEFAULT_SETTINGS));
      if (localConvs.length > 0) {
        const firstId = localConvs[0].id;
        setActiveConversationId(firstId);
        const allLocalMsgs = readLocal<Record<string, MessageRecord[]>>(LOCAL_KEYS.messages, {});
        setMessages(allLocalMsgs[firstId] ?? []);
      } else {
        setActiveConversationId(null);
        setMessages([]);
      }
      return;
    }

    let cancelled = false;
    const loadCloudData = async () => {
      try {
        const [profile, cloudMemories, cloudConvs, cloudReminders] = await Promise.all([
          ensureUserProfile(user.uid, user.displayName || 'Użytkownik', user.email),
          listMemories(user.uid),
          listConversations(user.uid),
          listReminders(user.uid),
        ]);
        if (cancelled) return;

        setSettings({
          avatarName: profile.avatarName || 'Vesper',
          language: profile.preferredLanguage || 'pl',
          lightMode: profile.lightMode ?? true,
          voiceReply: profile.voiceReply ?? false,
          webSearchEnabled: profile.webSearchEnabled ?? true,
        });
        setMemories(cloudMemories);
        setConversations(cloudConvs);
        setReminders(cloudReminders);

        if (cloudConvs.length > 0) {
          const firstId = cloudConvs[0].id;
          setActiveConversationId(firstId);
          const cloudMsgs = await listMessages(
            user.uid,
            firstId,
            profile.lightMode ? 30 : 60
          );
          if (!cancelled) {
            setMessages(cloudMsgs);
          }
        } else {
          setActiveConversationId(null);
          setMessages([]);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? 'Nie udało się wczytać danych z chmury. Sprawdź połączenie.'
              : 'Błąd synchronizacji.'
          );
        }
      }
    };

    void loadCloudData();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Lightweight background reminder checker
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      for (const rem of reminders) {
        if (rem.done || notifiedIdsRef.current.has(rem.id)) continue;
        const dueMs = Date.parse(rem.dueAt);
        if (Number.isFinite(dueMs) && dueMs <= now) {
          notifiedIdsRef.current.add(rem.id);
          setDueToast(rem.title);
          if (
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(`${settings.avatarName} — Przypomnienie`, {
                body: rem.title,
                icon: '/pwa-192x192.png',
              });
            } catch {
              // Ignore notification failure on restricted environments
            }
          }
        }
      }
    };

    checkDue();
    const timer = window.setInterval(checkDue, 30000);
    return () => window.clearInterval(timer);
  }, [reminders, settings.avatarName]);

  const persistLocalMessages = useCallback((convId: string, nextMessages: MessageRecord[]) => {
    const all = readLocal<Record<string, MessageRecord[]>>(LOCAL_KEYS.messages, {});
    all[convId] = nextMessages.slice(-40);
    writeLocal(LOCAL_KEYS.messages, all);
  }, []);

  const handleSignIn = async () => {
    setErrorMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'auth/popup-closed-by-user') {
        setErrorMessage('Nie udało się zalogować przez Google. Spróbuj ponownie.');
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleUpdateSettings = async (
    updates: Partial<LocalSettings>
  ) => {
    const next = { ...settings, ...updates };
    setSettings(next);
    if (!user) {
      writeLocal(LOCAL_KEYS.settings, next);
      return;
    }
    try {
      await updateUserProfile(user.uid, {
        ...(updates.avatarName !== undefined ? { avatarName: updates.avatarName } : {}),
        ...(updates.language !== undefined ? { preferredLanguage: updates.language } : {}),
        ...(updates.lightMode !== undefined ? { lightMode: updates.lightMode } : {}),
        ...(updates.voiceReply !== undefined ? { voiceReply: updates.voiceReply } : {}),
        ...(updates.webSearchEnabled !== undefined
          ? { webSearchEnabled: updates.webSearchEnabled }
          : {}),
      });
    } catch {
      setErrorMessage('Nie udało się zapisać ustawień w chmurze.');
    }
  };

  const handleSelectConversation = async (conversationId: string) => {
    setActiveConversationId(conversationId);
    setTab('chat');
    if (!user) {
      const all = readLocal<Record<string, MessageRecord[]>>(LOCAL_KEYS.messages, {});
      setMessages(all[conversationId] ?? []);
      return;
    }
    try {
      const cloudMsgs = await listMessages(
        user.uid,
        conversationId,
        settings.lightMode ? 30 : 60
      );
      setMessages(cloudMsgs);
    } catch {
      setErrorMessage('Nie udało się otworzyć historii tej rozmowy.');
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setTab('chat');
    setErrorMessage(null);
  };

  const handleDeleteConversation = async (conversationId: string) => {
    if (!user) {
      const nextConvs = conversations.filter((c) => c.id !== conversationId);
      setConversations(nextConvs);
      writeLocal(LOCAL_KEYS.conversations, nextConvs);
      const all = readLocal<Record<string, MessageRecord[]>>(LOCAL_KEYS.messages, {});
      delete all[conversationId];
      writeLocal(LOCAL_KEYS.messages, all);
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      return;
    }

    try {
      await removeConversation(user.uid, conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch {
      setErrorMessage('Nie udało się usunąć rozmowy.');
    }
  };

  const handleAddMemory = async (content: string, category: MemoryCategory, source: 'chat' | 'manual' = 'manual') => {
    if (!user) {
      const now = Date.now();
      const record: MemoryRecord = {
        id: localId(),
        userId: 'local',
        content: content.trim().slice(0, 600),
        category,
        source,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setMemories((prev) => {
        const next = [record, ...prev];
        writeLocal(LOCAL_KEYS.memories, next);
        return next;
      });
      return;
    }
    const created = await addMemory(user.uid, content, category, source);
    setMemories((prev) => [created, ...prev]);
  };

  const handleUpdateMemory = async (id: string, content: string, category: MemoryCategory) => {
    if (!user) {
      setMemories((prev) => {
        const next = prev.map((m) =>
          m.id === id ? { ...m, content, category, updatedAtMs: Date.now() } : m
        );
        writeLocal(LOCAL_KEYS.memories, next);
        return next;
      });
      return;
    }
    await updateMemory(user.uid, id, content, category);
    setMemories((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, content, category, updatedAtMs: Date.now() } : m
      )
    );
  };

  const handleDeleteMemory = async (id: string) => {
    if (!user) {
      setMemories((prev) => {
        const next = prev.filter((m) => m.id !== id);
        writeLocal(LOCAL_KEYS.memories, next);
        return next;
      });
      return;
    }
    await removeMemory(user.uid, id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddReminder = async (title: string, dueAt: string) => {
    if (!user) {
      const now = Date.now();
      const record: ReminderRecord = {
        id: localId(),
        userId: 'local',
        title: title.trim().slice(0, 200),
        dueAt,
        done: false,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setReminders((prev) => {
        const next = [record, ...prev];
        writeLocal(LOCAL_KEYS.reminders, next);
        return next;
      });
      return;
    }
    const created = await addReminder(user.uid, title, dueAt);
    setReminders((prev) => [created, ...prev]);
  };

  const handleToggleReminder = async (id: string, done: boolean) => {
    if (!user) {
      setReminders((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, done, updatedAtMs: Date.now() } : r));
        writeLocal(LOCAL_KEYS.reminders, next);
        return next;
      });
      return;
    }
    await toggleReminder(user.uid, id, done);
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, done, updatedAtMs: Date.now() } : r))
    );
  };

  const handleDeleteReminder = async (id: string) => {
    if (!user) {
      setReminders((prev) => {
        const next = prev.filter((r) => r.id !== id);
        writeLocal(LOCAL_KEYS.reminders, next);
        return next;
      });
      return;
    }
    await removeReminder(user.uid, id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSendMessage = async (text: string, image: CompressedImage | null) => {
    setErrorMessage(null);
    const displayText = text || 'Przeanalizuj załączone zdjęcie.';
    const convTitle = displayText.slice(0, 56);

    setIsSending(true);
    try {
      let convId = activeConversationId;
      let baseCount = conversations.find((c) => c.id === convId)?.messageCount ?? messages.length;

      if (!convId) {
        if (user) {
          const conv = await createConversation(user.uid, convTitle, settings.language);
          convId = conv.id;
          baseCount = 0;
          setConversations((prev) => [conv, ...prev]);
        } else {
          const now = Date.now();
          const localConv: ConversationRecord = {
            id: localId(),
            userId: 'local',
            title: convTitle,
            language: settings.language,
            messageCount: 0,
            createdAtMs: now,
            updatedAtMs: now,
          };
          convId = localConv.id;
          baseCount = 0;
          setConversations((prev) => {
            const next = [localConv, ...prev];
            writeLocal(LOCAL_KEYS.conversations, next);
            return next;
          });
        }
        setActiveConversationId(convId);
      }

      const historyPayload = messages.slice(-12).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      let userMsg: MessageRecord;
      if (user) {
        userMsg = await addMessage(user.uid, convId, {
          role: 'user',
          text: displayText,
          language: settings.language,
          hasImage: Boolean(image),
        });
      } else {
        userMsg = {
          id: localId(),
          userId: 'local',
          conversationId: convId,
          role: 'user',
          text: displayText,
          language: settings.language,
          hasImage: Boolean(image),
          createdAtMs: Date.now(),
        };
      }

      const withUser = [...messages, userMsg];
      setMessages(settings.lightMode ? withUser.slice(-30) : withUser);
      if (!user) persistLocalMessages(convId, withUser);

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: displayText,
          history: historyPayload,
          memories: memories.slice(0, 40).map((m) => ({
            category: m.category,
            content: m.content,
          })),
          language: settings.language,
          avatarName: settings.avatarName,
          webSearchEnabled: settings.webSearchEnabled,
          image: image ? { data: image.data, mimeType: image.mimeType } : null,
        }),
      });

      const data = (await response.json()) as {
        text?: string;
        sources?: SourceCitation[];
        learnedFacts?: Array<{ content: string; category: MemoryCategory }>;
        reminders?: Array<{ title: string; dueAt: string }>;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Błąd komunikacji z asystentem.');
      }

      const learnedList = Array.isArray(data.learnedFacts) ? data.learnedFacts : [];
      for (const fact of learnedList) {
        await handleAddMemory(fact.content, fact.category, 'chat');
      }

      const reminderList = Array.isArray(data.reminders) ? data.reminders : [];
      for (const rem of reminderList) {
        await handleAddReminder(rem.title, rem.dueAt);
      }

      const replyText = data.text ?? 'Gotowe.';
      let assistantMsg: MessageRecord;
      if (user) {
        assistantMsg = await addMessage(user.uid, convId, {
          role: 'assistant',
          text: replyText,
          language: settings.language,
          learnedCount: learnedList.length,
          sources: data.sources,
        });
        await updateConversationMeta(user.uid, convId, {
          messageCount: baseCount + 2,
          language: settings.language,
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? { ...c, messageCount: baseCount + 2, updatedAtMs: Date.now() }
              : c
          )
        );
      } else {
        assistantMsg = {
          id: localId(),
          userId: 'local',
          conversationId: convId,
          role: 'assistant',
          text: replyText,
          language: settings.language,
          learnedCount: learnedList.length,
          sources: data.sources,
          createdAtMs: Date.now(),
        };
        setConversations((prev) => {
          const next = prev.map((c) =>
            c.id === convId
              ? { ...c, messageCount: baseCount + 2, updatedAtMs: Date.now() }
              : c
          );
          writeLocal(LOCAL_KEYS.conversations, next);
          return next;
        });
      }

      const finalMsgs = [...withUser, assistantMsg];
      setMessages(settings.lightMode ? finalMsgs.slice(-30) : finalMsgs);
      if (!user) persistLocalMessages(convId, finalMsgs);

      if (settings.voiceReply && speech.ttsSupported) {
        speech.speak(replyText, resolveSpeechLang(settings.language), assistantMsg.id);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Nie udało się wysłać wiadomości.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleClearLocalCache = () => {
    Object.values(LOCAL_KEYS).forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    });
    if (!user) {
      setConversations([]);
      setMemories([]);
      setReminders([]);
      setMessages([]);
      setActiveConversationId(null);
      setSettings(DEFAULT_SETTINGS);
    } else if (messages.length > 20) {
      setMessages((prev) => prev.slice(-20));
    }
  };

  const navItems: Array<{ id: AppTab; label: string; icon: typeof MessageSquare }> = [
    { id: 'chat', label: 'Asystent', icon: MessageSquare },
    { id: 'memory', label: 'Pamięć', icon: BookOpen },
    { id: 'languages', label: 'Języki', icon: Globe },
    { id: 'settings', label: 'Ustawienia', icon: Settings },
  ];

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#090B12] text-[#EDF1FA]">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-72 lg:shrink-0 flex-col border-r border-white/[0.06] bg-[#0B0E17]">
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <span className="font-display text-lg font-semibold tracking-tight text-[#EDF1FA] whitespace-nowrap">
            Arise AI
          </span>
        </div>

        <div className="px-5 pb-5 flex flex-col items-center text-center gap-3 border-b border-white/[0.06]">
          <ShadowAvatar
            mood={avatarMood}
            size="lg"
            lightMode={settings.lightMode}
            name={settings.avatarName}
          />
          <div>
            <div className="font-display text-base font-semibold text-[#EDF1FA]">
              {settings.avatarName}
            </div>
            <div className="text-xs text-[#9BA6C1]">
              {resolveLanguageLabel(settings.language)} · {memories.length} w pamięci
            </div>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-100'
                    : 'text-[#9BA6C1] hover:bg-white/[0.04] hover:text-[#EDF1FA]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-2 flex-1 overflow-y-auto px-3 pb-3">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-xs font-medium text-[#9BA6C1]">Ostatnie rozmowy</span>
            <button
              type="button"
              onClick={handleNewConversation}
              aria-label="Nowa rozmowa"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#9BA6C1] hover:bg-white/[0.06] hover:text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="px-2 text-xs text-[#7D88A3]">Brak zapisanych rozmów</p>
          ) : (
            <div className="space-y-0.5">
              {conversations.slice(0, 12).map((conv) => (
                <div key={conv.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      void handleSelectConversation(conv.id);
                    }}
                    className={`min-h-[38px] flex-1 min-w-0 rounded-lg px-2.5 text-left text-xs truncate transition-colors ${
                      conv.id === activeConversationId && tab === 'chat'
                        ? 'bg-white/[0.08] text-white'
                        : 'text-[#9BA6C1] hover:bg-white/[0.04] hover:text-[#EDF1FA]'
                    }`}
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleDeleteConversation(conv.id);
                    }}
                    aria-label={`Usuń ${conv.title}`}
                    className="hidden group-hover:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7D88A3] hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-white/[0.06] p-3 space-y-2">
          <PWAInstallButton compact />
          {user ? (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="flex w-full min-h-[42px] items-center justify-between gap-2 rounded-xl px-3 text-xs text-[#B8C2DA] hover:bg-white/[0.04]"
            >
              <span className="truncate">{user.displayName || user.email}</span>
              <span className="shrink-0 text-indigo-300">Chmura</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                void handleSignIn();
              }}
              className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl bg-indigo-500 text-xs font-medium text-white hover:bg-indigo-400 transition-colors"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Zaloguj przez Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main content shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact mobile top bar (52px) */}
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] bg-[#0B0E17]/95 px-4 pt-safe lg:hidden">
          <span className="font-display text-base font-semibold tracking-tight text-[#EDF1FA] whitespace-nowrap shrink-0">
            Arise AI
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {!user && (
              <button
                type="button"
                onClick={() => {
                  void handleSignIn();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/[0.12] bg-[#141927] px-3 text-xs font-medium text-[#EDF1FA]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Zaloguj</span>
              </button>
            )}
          </div>
        </header>

        {/* Active view */}
        <main className="relative min-h-0 flex-1 overflow-hidden">
          {!isOnline && (
            <div className="bg-amber-950/80 border-b border-amber-500/30 px-4 py-1.5 text-center text-xs text-amber-200">
              Tryb offline — wyświetlam zapisane dane z pamięci podręcznej.
            </div>
          )}

          {dueToast && (
            <div className="fixed top-16 right-4 z-50 flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-indigo-400/40 bg-[#13192B] px-4 py-3 text-sm text-[#EDF1FA] shadow-xl">
              <div className="min-w-0">
                <div className="text-xs text-indigo-300">Przypomnienie</div>
                <div className="truncate font-medium">{dueToast}</div>
              </div>
              <button
                type="button"
                onClick={() => setDueToast(null)}
                aria-label="Zamknij przypomnienie"
                className="min-h-[36px] min-w-[36px] flex shrink-0 items-center justify-center rounded-lg hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {tab === 'chat' && (
            <ChatView
              avatarName={settings.avatarName}
              language={settings.language}
              lightMode={settings.lightMode}
              webSearchEnabled={settings.webSearchEnabled}
              messages={messages}
              conversations={conversations}
              activeConversationId={activeConversationId}
              isSending={isSending}
              avatarMood={avatarMood}
              errorMessage={errorMessage}
              sttSupported={speech.sttSupported}
              ttsSupported={speech.ttsSupported}
              isListening={speech.isListening}
              speakingMessageId={speech.speakingMessageId}
              memoryCount={memories.length}
              isSignedIn={Boolean(user)}
              onSendMessage={handleSendMessage}
              onSelectConversation={(id) => {
                void handleSelectConversation(id);
              }}
              onNewConversation={handleNewConversation}
              onDeleteConversation={(id) => {
                void handleDeleteConversation(id);
              }}
              onStartListening={speech.startListening}
              onStopListening={speech.stopListening}
              onSpeak={speech.speak}
              onStopSpeaking={speech.stopSpeaking}
              onDismissError={() => setErrorMessage(null)}
            />
          )}

          {tab === 'memory' && (
            <MemoryView
              memories={memories}
              isSignedIn={Boolean(user)}
              onAddMemory={(content, category) => handleAddMemory(content, category, 'manual')}
              onUpdateMemory={handleUpdateMemory}
              onDeleteMemory={handleDeleteMemory}
            />
          )}

          {tab === 'languages' && (
            <LanguagesView
              language={settings.language}
              onChangeLanguage={(code) => {
                void handleUpdateSettings({ language: code });
              }}
              ttsSupported={speech.ttsSupported}
              onSpeak={speech.speak}
            />
          )}

          {tab === 'settings' && (
            <SettingsView
              avatarName={settings.avatarName}
              lightMode={settings.lightMode}
              voiceReply={settings.voiceReply}
              webSearchEnabled={settings.webSearchEnabled}
              isSignedIn={Boolean(user)}
              userEmail={user?.email ?? null}
              userDisplayName={user?.displayName ?? null}
              reminders={reminders}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onUpdateSettings={handleUpdateSettings}
              onAddReminder={handleAddReminder}
              onToggleReminder={handleToggleReminder}
              onDeleteReminder={handleDeleteReminder}
              onClearLocalCache={handleClearLocalCache}
            />
          )}
        </main>

        {/* Compact mobile bottom tab bar (60px) */}
        <nav
          aria-label="Nawigacja główna"
          className="grid h-[60px] shrink-0 grid-cols-4 items-center border-t border-white/[0.06] bg-[#0B0E17]/95 pb-safe lg:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-indigo-300' : 'text-[#8E99B5]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AriseApp />
    </ErrorBoundary>
  );
}
