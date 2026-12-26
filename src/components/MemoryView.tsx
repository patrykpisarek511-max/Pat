import React, { useState } from 'react';
import { Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import type { MemoryRecord } from '../lib/firestore-service';
import {
  LIMITS,
  MEMORY_CATEGORY_LABELS,
  type MemoryCategory,
} from '../shared/constants';

interface MemoryViewProps {
  memories: MemoryRecord[];
  isSignedIn: boolean;
  onAddMemory: (content: string, category: MemoryCategory) => Promise<void>;
  onUpdateMemory: (id: string, content: string, category: MemoryCategory) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
}

const CATEGORIES: Array<'all' | MemoryCategory> = [
  'all',
  'profile',
  'preference',
  'goal',
  'skill',
  'fact',
];

export const MemoryView: React.FC<MemoryViewProps> = ({
  memories,
  isSignedIn,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}) => {
  const [filter, setFilter] = useState<'all' | MemoryCategory>('all');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('preference');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<MemoryCategory>('fact');

  const filtered = filter === 'all' ? memories : memories.filter((m) => m.category === filter);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = content.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      await onAddMemory(clean, category);
      setContent('');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    const clean = editText.trim();
    if (!clean) return;
    await onUpdateMemory(id, clean, editCategory);
    setEditingId(null);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 lg:px-10 lg:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[#EDF1FA]">
            Pamięć i nauka
          </h1>
          <p className="text-sm text-[#9BA6C1]">
            Asystent uczy się automatycznie podczas rozmów i wykorzystuje zapisane informacje w
            kolejnych odpowiedziach.{' '}
            {isSignedIn
              ? 'Wszystko synchronizuje się z chmurą.'
              : 'Zaloguj się w Ustawieniach, aby synchronizować pamięć w chmurze.'}
          </p>
        </div>

        {/* Add memory form */}
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-white/[0.08] bg-[#10141F] p-4 sm:p-5 space-y-3"
        >
          <div className="text-sm font-medium text-[#EDF1FA]">Naucz asystenta nowego faktu</div>
          <textarea
            rows={2}
            maxLength={LIMITS.memoryContentMax}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Np. Pracuję na zmianę poranną i chcę krótkie podsumowania po polsku."
            className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3.5 py-2.5 text-sm text-[#EDF1FA] placeholder:text-[#7D88A3] focus:border-indigo-400 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              aria-label="Kategoria pamięci"
              className="min-h-[42px] rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3 text-xs font-medium text-[#EDF1FA] focus:border-indigo-400 focus:outline-none"
            >
              {(['profile', 'preference', 'goal', 'skill', 'fact'] as MemoryCategory[]).map(
                (cat) => (
                  <option key={cat} value={cat}>
                    {MEMORY_CATEGORY_LABELS[cat]}
                  </option>
                )
              )}
            </select>

            <button
              type="submit"
              disabled={!content.trim() || saving}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl bg-indigo-500 px-4 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-40 transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Dodaj fakt</span>
            </button>
          </div>
        </form>

        {/* Interactive category filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`min-h-[40px] whitespace-nowrap shrink-0 rounded-xl px-3.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-indigo-500 text-white'
                    : 'bg-[#10141F] text-[#9BA6C1] hover:bg-[#171D2E] hover:text-[#EDF1FA]'
                }`}
              >
                {cat === 'all' ? 'Wszystkie' : MEMORY_CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>

        {/* Memory list */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#10141F]/60 px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-[#DCE4F7]">Brak zapisanych informacji</p>
            <p className="text-xs text-[#9BA6C1]">
              Powiedz w czacie „zapamiętaj, że…” albo dodaj fakt powyżej.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#10141F]">
            {filtered.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div key={item.id} className="p-4 sm:px-5">
                  {isEditing ? (
                    <div className="space-y-3">
                      <textarea
                        rows={2}
                        maxLength={LIMITS.memoryContentMax}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="w-full resize-none rounded-xl border border-indigo-400/50 bg-[#0B0E17] px-3 py-2 text-sm text-[#EDF1FA] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as MemoryCategory)}
                          className="min-h-[40px] rounded-xl border border-white/[0.1] bg-[#0B0E17] px-3 text-xs text-[#EDF1FA]"
                        >
                          {(
                            ['profile', 'preference', 'goal', 'skill', 'fact'] as MemoryCategory[]
                          ).map((cat) => (
                            <option key={cat} value={cat}>
                              {MEMORY_CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/[0.1] px-3 text-xs text-[#B8C2DA]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Anuluj</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleSaveEdit(item.id);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-indigo-500 px-3 text-xs font-medium text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Zapisz</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <p className="text-sm leading-relaxed text-[#EDF1FA] break-words">
                          {item.content}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA6C1]">
                          <span>{MEMORY_CATEGORY_LABELS[item.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.source === 'chat' ? 'Z czatu' : 'Dodano ręcznie'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {new Date(item.updatedAtMs).toLocaleDateString('pl-PL')}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditText(item.content);
                            setEditCategory(item.category);
                          }}
                          aria-label="Edytuj fakt"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9BA6C1] hover:bg-white/[0.06] hover:text-white transition-colors"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteMemory(item.id);
                          }}
                          aria-label="Usuń fakt"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9BA6C1] hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
