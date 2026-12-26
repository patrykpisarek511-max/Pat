export const AVATAR_ASSETS = {
  idle: '/src/assets/images/avatar_idle_1798316190868.jpg',
  thinking: '/src/assets/images/avatar_thinking_1798316190900.jpg',
  speaking: '/src/assets/images/avatar_speaking_1798316191386.jpg',
  backdrop: '/src/assets/images/hero_backdrop_1798316192235.jpg',
  icon: '/src/assets/images/app_icon_1798316192340.jpg',
} as const;

export const LIMITS = {
  displayNameMax: 100,
  avatarNameMax: 40,
  languageMax: 64,
  memoryContentMax: 600,
  conversationTitleMax: 120,
  messageTextMax: 16000,
  reminderTitleMax: 200,
  sourcesMax: 10,
} as const;

export type MemoryCategory = 'profile' | 'preference' | 'goal' | 'skill' | 'fact';
export type MemorySource = 'chat' | 'manual';
export type ChatRole = 'user' | 'assistant';
export type AvatarMood = 'idle' | 'thinking' | 'speaking';

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface LanguageOption {
  code: string;
  label: string;
  native: string;
  speechLang: string;
}

export const WORLD_LANGUAGES: LanguageOption[] = [
  { code: 'pl', label: 'Polski', native: 'Polski', speechLang: 'pl-PL' },
  { code: 'auto', label: 'Wykrywaj automatycznie (każdy język)', native: 'Auto', speechLang: 'pl-PL' },
  { code: 'en', label: 'Angielski', native: 'English', speechLang: 'en-US' },
  { code: 'de', label: 'Niemiecki', native: 'Deutsch', speechLang: 'de-DE' },
  { code: 'es', label: 'Hiszpański', native: 'Español', speechLang: 'es-ES' },
  { code: 'fr', label: 'Francuski', native: 'Français', speechLang: 'fr-FR' },
  { code: 'it', label: 'Włoski', native: 'Italiano', speechLang: 'it-IT' },
  { code: 'pt', label: 'Portugalski', native: 'Português', speechLang: 'pt-PT' },
  { code: 'uk', label: 'Ukraiński', native: 'Українська', speechLang: 'uk-UA' },
  { code: 'ru', label: 'Rosyjski', native: 'Русский', speechLang: 'ru-RU' },
  { code: 'ja', label: 'Japoński', native: '日本語', speechLang: 'ja-JP' },
  { code: 'ko', label: 'Koreański', native: '한국어', speechLang: 'ko-KR' },
  { code: 'zh', label: 'Chiński', native: '中文', speechLang: 'zh-CN' },
  { code: 'ar', label: 'Arabski', native: 'العربية', speechLang: 'ar-SA' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', speechLang: 'hi-IN' },
  { code: 'tr', label: 'Turecki', native: 'Türkçe', speechLang: 'tr-TR' },
  { code: 'nl', label: 'Niderlandzki', native: 'Nederlands', speechLang: 'nl-NL' },
  { code: 'sv', label: 'Szwedzki', native: 'Svenska', speechLang: 'sv-SE' },
  { code: 'cs', label: 'Czeski', native: 'Čeština', speechLang: 'cs-CZ' },
  { code: 'sk', label: 'Słowacki', native: 'Slovenčina', speechLang: 'sk-SK' },
  { code: 'no', label: 'Norweski', native: 'Norsk', speechLang: 'nb-NO' },
  { code: 'fi', label: 'Fiński', native: 'Suomi', speechLang: 'fi-FI' },
  { code: 'da', label: 'Duński', native: 'Dansk', speechLang: 'da-DK' },
  { code: 'el', label: 'Grecki', native: 'Ελληνικά', speechLang: 'el-GR' },
  { code: 'he', label: 'Hebrajski', native: 'עברית', speechLang: 'he-IL' },
  { code: 'vi', label: 'Wietnamski', native: 'Tiếng Việt', speechLang: 'vi-VN' },
  { code: 'th', label: 'Tajski', native: 'ไทย', speechLang: 'th-TH' },
  { code: 'id', label: 'Indonezyjski', native: 'Bahasa Indonesia', speechLang: 'id-ID' },
  { code: 'ro', label: 'Rumuński', native: 'Română', speechLang: 'ro-RO' },
  { code: 'hu', label: 'Węgierski', native: 'Magyar', speechLang: 'hu-HU' },
  { code: 'bg', label: 'Bułgarski', native: 'Български', speechLang: 'bg-BG' },
  { code: 'hr', label: 'Chorwacki', native: 'Hrvatski', speechLang: 'hr-HR' },
  { code: 'sw', label: 'Suahili', native: 'Kiswahili', speechLang: 'sw-KE' },
  { code: 'fa', label: 'Perski', native: 'فارسی', speechLang: 'fa-IR' },
];

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  profile: 'Profil',
  preference: 'Preferencje',
  goal: 'Cele',
  skill: 'Umiejętności',
  fact: 'Fakty',
};

export function resolveLanguageLabel(code: string): string {
  const match = WORLD_LANGUAGES.find((item) => item.code === code);
  return match ? match.label : code || 'Polski';
}

export function resolveSpeechLang(code: string): string {
  const match = WORLD_LANGUAGES.find((item) => item.code === code);
  return match ? match.speechLang : 'pl-PL';
}
