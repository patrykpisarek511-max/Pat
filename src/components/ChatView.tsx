import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Camera,
  ExternalLink,
  History,
  Mic,
  MicOff,
  Plus,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ConversationRecord, MessageRecord } from '../lib/firestore-service';
import { compressImageFile, type CompressedImage } from '../lib/image-utils';
import {
  AVATAR_ASSETS,
  resolveLanguageLabel,
  resolveSpeechLang,
  type AvatarMood,
} from '../shared/constants';
import { ShadowAvatar } from './ShadowAvatar';

interface ChatViewProps {
  avatarName: string;
  language: string;
  lightMode: boolean;
  webSearchEnabled: boolean;
  messages: MessageRecord[];
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  isSending: boolean;
  avatarMood: AvatarMood;
  errorMessage: string | null;
  sttSupported: boolean;
  ttsSupported: boolean;
  isListening: boolean;
  speakingMessageId: string | null;
  memoryCount: number;
  isSignedIn: boolean;
  onSendMessage: (text: string, image: CompressedImage | null) => Promise<void>;
  onSelectConversation: (conversationId: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (conversationId: string) => void;
  onStartListening: (lang: string, onTranscript: (text: string) => void) => void;
  onStopListening: () => void;
  onSpeak: (text: string, lang: string, messageId: string) => void;
  onStopSpeaking: () => void;
  onDismissError: () => void;
}

const STARTER_PROMPTS = [
  'Sprawdź najnowsze wiadomości technologiczne na dzisiaj',
  'Zapamiętaj, że używam Galaxy S24 Ultra i lubię zwięzłe odpowiedzi',
  'Przetłumacz „Spotkajmy się jutro o 18:00” na japoński i angielski',
  'Przypomnij mi za 25 minut o krótkiej przerwie',
];

export const ChatView: React.FC<ChatViewProps> = ({
  avatarName,
  language,
  lightMode,
  webSearchEnabled,
  messages,
  conversations,
  activeConversationId,
  isSending,
  avatarMood,
  errorMessage,
  sttSupported,
  ttsSupported,
  isListening,
  speakingMessageId,
  memoryCount,
  isSignedIn,
  onSendMessage,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onStartListening,
  onStopListening,
  onSpeak,
  onStopSpeaking,
  onDismissError,
}) => {
  const [draft, setDraft] = useState('');
  const [attachedImage, setAttachedImage] = useState<CompressedImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [showHistorySheet, setShowHistorySheet] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: lightMode ? 'auto' : 'smooth' });
  }, [messages.length, isSending, lightMode]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 132)}px`;
  }, [draft]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImageError(null);
    try {
      const compressed = await compressImageFile(file, 1024);
      setAttachedImage(compressed);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Nie udało się wczytać zdjęcia.');
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if ((!text && !attachedImage) || isSending) return;
    const imageToSend = attachedImage;
    setDraft('');
    setAttachedImage(null);
    setImageError(null);
    await onSendMessage(text, imageToSend);
  };

  const handleMicToggle = () => {
    if (isListening) {
      onStopListening();
      return;
    }
    onStartListening(resolveSpeechLang(language), (transcript) => {
      setDraft(transcript);
    });
  };

  const moodLabel =
    avatarMood === 'thinking'
      ? 'Analizuję zapytanie…'
      : avatarMood === 'speaking'
        ? 'Czytam odpowiedź…'
        : `${resolveLanguageLabel(language)} · ${memoryCount} ${memoryCount === 1 ? 'fakt' : 'faktów'} w pamięci`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Compact conversation toolbar inside main pane */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-2.5 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="lg:hidden">
            <ShadowAvatar mood={avatarMood} size="sm" lightMode={lightMode} name={avatarName} />
          </div>
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-semibold text-[#EDF1FA] lg:text-base">
              {avatarName}
            </div>
            <div className="truncate text-xs text-[#9BA6C1]">
              {moodLabel}
              {!isSignedIn && ' · Tryb lokalny'}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHistorySheet(true)}
            aria-label="Historia rozmów"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-medium text-[#B8C2DA] hover:bg-white/[0.06] hover:text-white transition-colors lg:hidden"
          >
            <History className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNewConversation}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-white/[0.1] bg-[#131826] px-3 text-xs font-medium text-[#EDF1FA] hover:bg-[#1B2235] transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nowy czat</span>
          </button>
        </div>
      </div>

      {/* Scrollable feed */}
      <div className="relative flex-1 overflow-y-auto px-4 py-5 lg:px-8">
        {messages.length === 0 ? (
          <div className="relative mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center py-6 text-center">
            {!lightMode && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -mx-4 overflow-hidden opacity-25"
              >
                <img
                  src={AVATAR_ASSETS.backdrop}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#090B12] via-transparent to-[#090B12]" />
              </div>
            )}

            <div className="relative z-10 flex flex-col items-center space-y-5">
              <ShadowAvatar mood={avatarMood} size="xl" lightMode={lightMode} name={avatarName} />
              <div className="space-y-2 max-w-lg">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDF1FA] [text-wrap:balance]">
                  W czym mogę Ci teraz pomóc?
                </h1>
                <p className="text-sm leading-relaxed text-[#9BA6C1]">
                  Działam w chmurze, aby nie obciążać Twojego telefonu. Zapamiętuję ważne informacje,
                  sprawdzam aktualne źródła i rozmawiam w każdym języku świata.
                </p>
              </div>

              <div className="grid w-full grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      void onSendMessage(prompt, null);
                    }}
                    className="min-h-[52px] rounded-2xl border border-white/[0.08] bg-[#10141F]/90 px-4 py-3 text-left text-xs leading-relaxed text-[#DCE4F7] hover:border-indigo-400/40 hover:bg-[#151B2B] transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5 pb-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSpeakingThis = speakingMessageId === msg.id;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md bg-indigo-500/20 border border-indigo-400/25 px-4 py-3 text-sm leading-relaxed text-[#F2F5FC] sm:max-w-[78%]">
                      {msg.hasImage && (
                        <div className="mb-1.5 text-xs text-indigo-200/80">Załączone zdjęcie</div>
                      )}
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="pt-0.5">
                    <ShadowAvatar
                      mood={isSpeakingThis ? 'speaking' : 'idle'}
                      size="sm"
                      lightMode={lightMode}
                      name={avatarName}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="rounded-2xl rounded-tl-md border border-white/[0.07] bg-[#10141F] px-4 py-3.5 text-sm leading-relaxed text-[#E6ECF8]">
                      <div className="max-w-none break-words text-sm leading-relaxed text-[#E6ECF8]">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
                            ul: ({ children }) => <ul className="my-2 list-disc pl-5 space-y-1">{children}</ul>,
                            ol: ({ children }) => <ol className="my-2 list-decimal pl-5 space-y-1">{children}</ol>,
                            li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                            h1: ({ children }) => <h3 className="mt-3 mb-1.5 text-base font-semibold text-white">{children}</h3>,
                            h2: ({ children }) => <h3 className="mt-3 mb-1.5 text-base font-semibold text-white">{children}</h3>,
                            h3: ({ children }) => <h4 className="mt-2.5 mb-1 text-sm font-semibold text-white">{children}</h4>,
                            strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
                            blockquote: ({ children }) => (
                              <blockquote className="my-2 rounded-lg border border-white/[0.08] bg-[#090B12]/70 px-3 py-2 text-[#C7D0E6]">
                                {children}
                              </blockquote>
                            ),
                            pre: ({ children }) => (
                              <pre className="my-2.5 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#090B12] p-3 font-mono text-xs text-indigo-100">
                                {children}
                              </pre>
                            ),
                            code: ({ className, children }) =>
                              className ? (
                                <code className="font-mono text-xs">{children}</code>
                              ) : (
                                <code className="rounded bg-[#090B12] px-1.5 py-0.5 font-mono text-xs text-indigo-200">
                                  {children}
                                </code>
                              ),
                            a: ({ href, children }) => (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2"
                              >
                                {children}
                              </a>
                            ),
                          }}
                        >
                          {msg.text}
                        </ReactMarkdown>
                      </div>

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 border-t border-white/[0.06] pt-2.5 space-y-1.5">
                          <div className="text-xs text-[#9BA6C1]">Źródła</div>
                          <div className="flex flex-col gap-1">
                            {msg.sources.map((source) => (
                              <a
                                key={source.url}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-w-0 items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200 transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{source.title || source.url}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 px-1 text-xs text-[#9BA6C1]">
                      <span>
                        {new Date(msg.createdAtMs).toLocaleTimeString('pl-PL', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {typeof msg.learnedCount === 'number' && msg.learnedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-indigo-300">
                            Zapamiętano: {msg.learnedCount}
                          </span>
                        </>
                      )}
                      {ttsSupported && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isSpeakingThis) {
                              onStopSpeaking();
                            } else {
                              onSpeak(msg.text, resolveSpeechLang(language), msg.id);
                            }
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs text-[#9BA6C1] hover:bg-white/[0.06] hover:text-[#EDF1FA] transition-colors"
                        >
                          {isSpeakingThis ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Zatrzymaj</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Odsłuchaj</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-start gap-3">
                <ShadowAvatar mood="thinking" size="sm" lightMode={lightMode} name={avatarName} />
                <div className="rounded-2xl rounded-tl-md border border-indigo-400/20 bg-[#10141F] px-4 py-3 text-sm text-[#9BA6C1]">
                  Przetwarzam w chmurze{webSearchEnabled ? ' i sprawdzam źródła' : ''}…
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Error banner */}
      {(errorMessage || imageError) && (
        <div className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200 lg:mx-8">
          <span className="min-w-0">{errorMessage || imageError}</span>
          <button
            type="button"
            onClick={() => {
              onDismissError();
              setImageError(null);
            }}
            aria-label="Zamknij komunikat"
            className="min-h-[36px] min-w-[36px] flex shrink-0 items-center justify-center rounded-lg hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-white/[0.06] bg-[#0B0E17]/95 px-3 py-2.5 lg:px-8 lg:py-3.5"
      >
        <div className="mx-auto max-w-3xl space-y-2">
          {attachedImage && (
            <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#131826] p-2">
              <img
                src={attachedImage.previewUrl}
                alt="Podgląd załączonego zdjęcia"
                className="h-12 w-12 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1 text-xs text-[#C7D0E6]">
                Zdjęcie gotowe do analizy (skompresowane pod telefon)
              </div>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                aria-label="Usuń zdjęcie"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9BA6C1] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                void handleFileChange(e);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Dodaj zdjęcie lub użyj aparatu"
              className="min-h-[46px] min-w-[46px] flex shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121725] text-[#B8C2DA] hover:bg-[#1A2133] hover:text-white transition-colors"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="relative flex-1">
              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder={`Zapytaj ${avatarName} w dowolnym języku…`}
                className="w-full min-h-[46px] resize-none rounded-xl border border-white/[0.1] bg-[#121725] px-3.5 py-3 text-sm text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
              />
            </div>

            {sttSupported && (
              <button
                type="button"
                onClick={handleMicToggle}
                aria-label={isListening ? 'Zatrzymaj dyktowanie' : 'Mów do mikrofonu'}
                className={`min-h-[46px] min-w-[46px] flex shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  isListening
                    ? 'border-indigo-400 bg-indigo-500/25 text-indigo-200'
                    : 'border-white/[0.08] bg-[#121725] text-[#B8C2DA] hover:bg-[#1A2133] hover:text-white'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Mic className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="submit"
              disabled={isSending || (!draft.trim() && !attachedImage)}
              aria-label="Wyślij wiadomość"
              className="min-h-[46px] min-w-[46px] flex shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white hover:bg-indigo-400 disabled:opacity-40 disabled:hover:bg-indigo-500 transition-colors"
            >
              <Send className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>

      {/* Mobile conversation history bottom sheet */}
      {showHistorySheet && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setShowHistorySheet(false)}
        >
          <div
            className="w-full max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-white/[0.1] bg-[#0F131F] p-5 pb-8 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-white/15" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#EDF1FA]">Historia rozmów</h2>
              <button
                type="button"
                onClick={() => {
                  onNewConversation();
                  setShowHistorySheet(false);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-indigo-500 px-3 text-xs font-medium text-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nowy</span>
              </button>
            </div>
            {conversations.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#9BA6C1]">
                Brak zapisanych rozmów.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {conversations.map((conv) => (
                  <div key={conv.id} className="flex items-center gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        setShowHistorySheet(false);
                      }}
                      className={`min-h-[48px] flex-1 min-w-0 rounded-xl px-3 py-2 text-left transition-colors ${
                        conv.id === activeConversationId
                          ? 'bg-indigo-500/15 text-indigo-100'
                          : 'text-[#DCE4F7] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="truncate text-sm font-medium">{conv.title}</div>
                      <div className="text-xs text-[#9BA6C1] tabular-nums">
                        {conv.messageCount} wiad. · {resolveLanguageLabel(conv.language)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Usuń rozmowę ${conv.title}`}
                      className="min-h-[44px] min-w-[44px] flex shrink-0 items-center justify-center rounded-xl text-[#9BA6C1] hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
