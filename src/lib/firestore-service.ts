import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  LIMITS,
  type ChatRole,
  type MemoryCategory,
  type MemorySource,
  type SourceCitation,
} from '../shared/constants';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface UserProfileRecord {
  userId: string;
  displayName: string;
  email?: string;
  preferredLanguage: string;
  lightMode: boolean;
  voiceReply: boolean;
  webSearchEnabled: boolean;
  avatarName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemoryRecord {
  id: string;
  userId: string;
  content: string;
  category: MemoryCategory;
  source: MemorySource;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  title: string;
  language: string;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MessageRecord {
  id: string;
  userId: string;
  conversationId: string;
  role: ChatRole;
  text: string;
  language?: string;
  hasImage?: boolean;
  learnedCount?: number;
  sources?: SourceCitation[];
  createdAtMs: number;
}

export interface ReminderRecord {
  id: string;
  userId: string;
  title: string;
  dueAt: string;
  done: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

function toMillis(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn.call(value);
  }
  return Date.now();
}

function safeId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function sanitizeSources(sources?: SourceCitation[]): SourceCitation[] {
  if (!Array.isArray(sources)) return [];
  return sources
    .filter((s) => s && typeof s.url === 'string' && s.url.startsWith('http'))
    .slice(0, LIMITS.sourcesMax)
    .map((s) => ({
      url: s.url.slice(0, 500),
      ...(s.title ? { title: s.title.slice(0, 200) } : {}),
    }));
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email?: string | null
): Promise<UserProfileRecord> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileRecord;
    }
    const payload = {
      userId: uid,
      displayName: clampString(displayName || 'Użytkownik', LIMITS.displayNameMax) || 'Użytkownik',
      ...(email ? { email: clampString(email, 254) } : {}),
      preferredLanguage: 'pl',
      lightMode: true,
      voiceReply: false,
      webSearchEnabled: true,
      avatarName: 'Vesper',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      userId: uid,
      displayName: payload.displayName,
      ...(email ? { email: clampString(email, 254) } : {}),
      preferredLanguage: 'pl',
      lightMode: true,
      voiceReply: false,
      webSearchEnabled: true,
      avatarName: 'Vesper',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfileRecord,
      'displayName' | 'preferredLanguage' | 'lightMode' | 'voiceReply' | 'webSearchEnabled' | 'avatarName'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof updates.displayName === 'string') {
      payload.displayName = clampString(updates.displayName, LIMITS.displayNameMax) || 'Użytkownik';
    }
    if (typeof updates.preferredLanguage === 'string') {
      payload.preferredLanguage = clampString(updates.preferredLanguage, LIMITS.languageMax) || 'pl';
    }
    if (typeof updates.lightMode === 'boolean') {
      payload.lightMode = updates.lightMode;
    }
    if (typeof updates.voiceReply === 'boolean') {
      payload.voiceReply = updates.voiceReply;
    }
    if (typeof updates.webSearchEnabled === 'boolean') {
      payload.webSearchEnabled = updates.webSearchEnabled;
    }
    if (typeof updates.avatarName === 'string') {
      payload.avatarName = clampString(updates.avatarName, LIMITS.avatarNameMax) || 'Vesper';
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listMemories(uid: string): Promise<MemoryRecord[]> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(
      collection(db, 'users', uid, 'memories'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        content: String(data.content ?? ''),
        category: (data.category as MemoryCategory) ?? 'fact',
        source: (data.source as MemorySource) ?? 'manual',
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addMemory(
  uid: string,
  content: string,
  category: MemoryCategory,
  source: MemorySource
): Promise<MemoryRecord> {
  const id = safeId();
  const path = `users/${uid}/memories/${id}`;
  const cleanContent = clampString(content, LIMITS.memoryContentMax);
  if (!cleanContent) {
    throw new Error('Treść pamięci nie może być pusta.');
  }
  try {
    await setDoc(doc(db, 'users', uid, 'memories', id), {
      userId: uid,
      content: cleanContent,
      category,
      source,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id,
      userId: uid,
      content: cleanContent,
      category,
      source,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemory(
  uid: string,
  memoryId: string,
  content: string,
  category: MemoryCategory
): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  const cleanContent = clampString(content, LIMITS.memoryContentMax);
  if (!cleanContent) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'memories', memoryId), {
      content: cleanContent,
      category,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listConversations(uid: string): Promise<ConversationRecord[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        title: String(data.title ?? 'Rozmowa'),
        language: String(data.language ?? 'pl'),
        messageCount: Number(data.messageCount ?? 0),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConversation(
  uid: string,
  title: string,
  language: string
): Promise<ConversationRecord> {
  const id = safeId();
  const path = `users/${uid}/conversations/${id}`;
  const cleanTitle = clampString(title || 'Nowa rozmowa', LIMITS.conversationTitleMax) || 'Nowa rozmowa';
  const cleanLang = clampString(language || 'pl', LIMITS.languageMax) || 'pl';
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', id), {
      userId: uid,
      title: cleanTitle,
      language: cleanLang,
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id,
      userId: uid,
      title: cleanTitle,
      language: cleanLang,
      messageCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateConversationMeta(
  uid: string,
  conversationId: string,
  updates: { title?: string; language?: string; messageCount?: number }
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof updates.title === 'string') {
      payload.title = clampString(updates.title, LIMITS.conversationTitleMax) || 'Rozmowa';
    }
    if (typeof updates.language === 'string') {
      payload.language = clampString(updates.language, LIMITS.languageMax) || 'pl';
    }
    if (typeof updates.messageCount === 'number') {
      payload.messageCount = Math.min(Math.max(Math.round(updates.messageCount), 0), 5000);
    }
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeConversation(uid: string, conversationId: string): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listMessages(
  uid: string,
  conversationId: string,
  maxItems = 50
): Promise<MessageRecord[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(Math.min(Math.max(maxItems, 10), 100))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId),
          conversationId: String(data.conversationId),
          role: (data.role as ChatRole) ?? 'assistant',
          text: String(data.text ?? ''),
          language: typeof data.language === 'string' ? data.language : undefined,
          hasImage: Boolean(data.hasImage),
          learnedCount: typeof data.learnedCount === 'number' ? data.learnedCount : undefined,
          sources: Array.isArray(data.sources) ? (data.sources as SourceCitation[]) : undefined,
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .reverse();
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addMessage(
  uid: string,
  conversationId: string,
  input: {
    role: ChatRole;
    text: string;
    language?: string;
    hasImage?: boolean;
    learnedCount?: number;
    sources?: SourceCitation[];
  }
): Promise<MessageRecord> {
  const id = safeId();
  const path = `users/${uid}/conversations/${conversationId}/messages/${id}`;
  const cleanText = clampString(input.text, LIMITS.messageTextMax);
  if (!cleanText) {
    throw new Error('Wiadomość nie może być pusta.');
  }
  const cleanSources = sanitizeSources(input.sources);
  const cleanLang = input.language ? clampString(input.language, LIMITS.languageMax) : undefined;
  const cleanLearned =
    typeof input.learnedCount === 'number'
      ? Math.min(Math.max(Math.round(input.learnedCount), 0), 10)
      : undefined;

  const payload: Record<string, unknown> = {
    userId: uid,
    conversationId,
    role: input.role,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  if (cleanLang) payload.language = cleanLang;
  if (typeof input.hasImage === 'boolean') payload.hasImage = input.hasImage;
  if (typeof cleanLearned === 'number' && cleanLearned > 0) payload.learnedCount = cleanLearned;
  if (cleanSources.length > 0) payload.sources = cleanSources;

  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', id), payload);
    return {
      id,
      userId: uid,
      conversationId,
      role: input.role,
      text: cleanText,
      language: cleanLang,
      hasImage: input.hasImage,
      learnedCount: cleanLearned,
      sources: cleanSources.length > 0 ? cleanSources : undefined,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listReminders(uid: string): Promise<ReminderRecord[]> {
  const path = `users/${uid}/reminders`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reminders'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        title: String(data.title ?? ''),
        dueAt: String(data.dueAt ?? ''),
        done: Boolean(data.done),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addReminder(
  uid: string,
  title: string,
  dueAt: string
): Promise<ReminderRecord> {
  const id = safeId();
  const path = `users/${uid}/reminders/${id}`;
  const cleanTitle = clampString(title, LIMITS.reminderTitleMax);
  const cleanDue = clampString(dueAt || new Date(Date.now() + 30 * 60000).toISOString(), 40);
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', id), {
      userId: uid,
      title: cleanTitle,
      dueAt: cleanDue,
      done: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id,
      userId: uid,
      title: cleanTitle,
      dueAt: cleanDue,
      done: false,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleReminder(
  uid: string,
  reminderId: string,
  done: boolean
): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), {
      done,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeReminder(uid: string, reminderId: string): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
