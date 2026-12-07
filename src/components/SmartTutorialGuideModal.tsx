import React, { useEffect, useState } from 'react';
import { BookOpen, Crown, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  SMART_TUTORIAL_CATALOG,
  type SmartTutorialEntry,
} from '../game/playerSystems';
import { SwampGhostSprite } from './SwampGhostSprite';

export interface SmartTutorialGuideModalProps {
  open: boolean;
  seenIds: readonly string[];
  onResetFirstEncounterTips: () => void;
  onClose: () => void;
}

type GuideFilter = 'all' | 'group1' | 'group2' | 'boss';

export function SmartTutorialGuideModal({
  open,
  seenIds,
  onResetFirstEncounterTips,
  onClose,
}: SmartTutorialGuideModalProps) {
  const [filter, setFilter] = useState<GuideFilter>('all');
  const [resetNotice, setResetNotice] = useState(false);

  useEffect(() => {
    if (!open) {
      setResetNotice(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const filteredEntries: readonly SmartTutorialEntry[] = SMART_TUTORIAL_CATALOG.filter((entry) => {
    if (filter === 'all') return true;
    if (filter === 'boss') return entry.isBoss;
    if (filter === 'group1') return !entry.isBoss && entry.unlockLevel <= 5;
    return !entry.isBoss && entry.unlockLevel >= 11;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C120E]/82 p-2.5 sm:p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-tutorial-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="smart-tutorial-guide-modal"
        className="flex w-full max-w-[580px] max-h-[calc(100dvh-1.25rem)] flex-col overflow-hidden rounded-[26px] border-[3px] border-[#26180E] bg-[#F3E5C5] shadow-[0_14px_34px_rgba(0,0,0,0.68)]"
      >
        {/* Header */}
        <header className="shrink-0 border-b-[3px] border-[#26180E] bg-gradient-to-b from-[#6B4828] via-[#51341B] to-[#3B2411] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26180E] bg-[#7A5430] text-[#FDE08E]">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="smart-tutorial-guide-title"
                  className="font-display text-lg sm:text-xl font-black text-[#FDE08E] truncate"
                >
                  AKILLI HAYALET REHBERİ
                </h2>
                <p className="text-[10px] sm:text-[11px] font-bold text-[#E6D4B2]">
                  Seviye 1–20 hayaletleri ve Boss ipuçları · İstediğin zaman tekrar incele
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="tutorial-guide-close-btn"
              onClick={onClose}
              aria-label="Rehberi kapat"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26180E] bg-[#7A5430] text-[#FFF7E2] hover:bg-[#8E643A] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'group1', label: '1. Grup' },
                { id: 'group2', label: '2. Grup' },
                { id: 'boss', label: 'Bosslar' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[34px] rounded-xl border-2 px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                    active
                      ? 'border-[#26180E] bg-[#F3E5C5] text-[#26180E]'
                      : 'border-[#26180E]/80 bg-[#3A2411] text-[#E6D4B2] hover:bg-[#4B2F18]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2.5">
          {filteredEntries.map((entry) => {
            const seen = seenIds.includes(entry.id);
            return (
              <article
                key={entry.id}
                data-testid={`tutorial-guide-card-${entry.id}`}
                data-required-hits={entry.requiredHits}
                className={`rounded-2xl border-2 p-3 flex items-center gap-3 ${
                  entry.isBoss
                    ? 'border-[#B45309] bg-[#FFFBEB]'
                    : 'border-[#7C5A34] bg-[#FFF8E7]'
                }`}
              >
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-[#B3956B] bg-[#E8D5AE] p-1.5">
                  <SwampGhostSprite kind={entry.kind} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-black uppercase ${
                        entry.isBoss
                          ? 'bg-[#B45309] text-white'
                          : 'bg-[#264739] text-[#F3E5C5]'
                      }`}
                    >
                      {entry.isBoss && <Crown className="h-2.5 w-2.5" aria-hidden="true" />}
                      <span>Sv. {entry.unlockLevel}</span>
                    </span>
                    <span
                      data-testid={`tutorial-hits-${entry.id}`}
                      className="rounded-md border border-[#26180E] bg-[#FACC15] px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#26180E]"
                    >
                      {entry.requiredHits} Dokunuş
                    </span>
                    {seen && (
                      <span className="text-[10px] font-bold text-[#1F5E3B]">
                        ✓ Görüldü
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 font-display text-sm sm:text-base font-black text-[#26180E] leading-tight">
                    {entry.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-bold text-[#3B2613] leading-snug">
                    {entry.shortTip}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#6E5334] leading-snug">
                    {entry.kidFriendlyHint}
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Footer: Replay / Reset First-Time Tips */}
        <footer className="shrink-0 border-t-2 border-[#C7AE82] bg-[#E8D5AE] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="tutorial-reset-tips-btn"
            onClick={() => {
              onResetFirstEncounterTips();
              setResetNotice(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border-2 border-[#7C5A34] bg-[#FFF8E7] px-3 py-1.5 text-xs font-extrabold text-[#3B2613] hover:bg-[#FDE68A] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Oyun İçi İpuçlarını Yeniden Göster</span>
          </button>

          {resetNotice ? (
            <span
              data-testid="tutorial-reset-feedback"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1F5E3B]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              İpuçları sıfırlandı!
            </span>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-xl border-2 border-[#26180E] bg-[#1F5E3B] px-4 py-1.5 text-xs font-black text-white cursor-pointer"
            >
              Tamam
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
