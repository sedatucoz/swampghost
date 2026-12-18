import React from 'react';
import { Crown, Star } from 'lucide-react';
import { SwampGhostSprite } from './SwampGhostSprite';

export interface LevelCompleteCelebrationProps {
  level: number;
  starsEarned: 1 | 2 | 3;
  isBoss: boolean;
}

const CELEBRATION_SPARK_CLASSES = [
  'left-[14%] bottom-[26%] swamp-celebrate-spark-1 bg-[#FDE68A]',
  'left-[24%] bottom-[20%] swamp-celebrate-spark-2 bg-[#A7F3D0]',
  'left-[36%] bottom-[24%] swamp-celebrate-spark-3 bg-[#F4DBC5]',
  'left-[48%] bottom-[18%] swamp-celebrate-spark-4 bg-[#EAB34B]',
  'left-[60%] bottom-[25%] swamp-celebrate-spark-5 bg-[#A7F3D0]',
  'left-[72%] bottom-[21%] swamp-celebrate-spark-6 bg-[#FDE68A]',
  'left-[84%] bottom-[28%] swamp-celebrate-spark-7 bg-[#F4DBC5]',
  'left-[30%] bottom-[34%] swamp-celebrate-spark-8 bg-[#FDE68A]',
  'left-[54%] bottom-[32%] swamp-celebrate-spark-9 bg-[#EAB34B]',
  'left-[76%] bottom-[36%] swamp-celebrate-spark-10 bg-[#A7F3D0]',
];

/**
 * 2-second non-interactive Swamp Ghost level-up & completion effect + input-lock veil.
 * Plays a crisp ~1s celebratory swamp-firefly burst and holds the compact crest smoothly
 * until the redesigned LevelCompleteModal opens at 2.0s.
 */
export function LevelCompleteCelebration({
  level,
  starsEarned,
  isBoss,
}: LevelCompleteCelebrationProps) {
  return (
    <div
      data-testid="level-complete-celebration"
      data-level={level}
      data-boss={isBoss ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden pointer-events-auto select-none"
    >
      {/* Subtle misty swamp-amber radial aura pulse */}
      <div
        aria-hidden="true"
        className="swamp-celebrate-aura absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(234,179,75,0.24)_0%,rgba(84,114,88,0.22)_44%,rgba(14,22,20,0.52)_100%)]"
      />

      {/* Rising celebratory swamp fireflies */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
        {CELEBRATION_SPARK_CLASSES.map((cls, idx) => (
          <span
            key={idx}
            className={`absolute h-2 w-2 rounded-full border border-[#26180E]/50 shadow-[0_0_8px_rgba(253,230,138,0.85)] ${cls}`}
          />
        ))}
      </div>

      {/* Compact Swamp Ghost Level-Up / Clear Crest matching SwampNoticeCard proportions */}
      <div className="swamp-celebrate-crest relative mx-4 flex w-[min(66vw,246px)] max-w-[248px] flex-col items-center rounded-xl border-2 border-[var(--color-cream)]/90 bg-[#1F2E28]/96 px-3.5 py-3 text-center shadow-[0_8px_24px_rgba(8,14,14,0.72)]">
        <div className="flex items-center gap-2">
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-swamp)] bg-[#14201C] p-1">
            <SwampGhostSprite kind="normal" className="h-full w-full" />
          </div>
          <div className="min-w-0 text-left">
            <div className="inline-flex items-center gap-1 rounded bg-[var(--color-cream)] px-1.5 py-[2px] text-[8.5px] font-black tracking-[0.1em] uppercase text-[#1E2B25] leading-none">
              {isBoss && <Crown className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
              <span>SEVİYE {level}</span>
            </div>
            <h2 className="mt-1 font-display text-[15px] font-extrabold tracking-wide text-[#F4E6CE] leading-tight">
              {isBoss ? 'BOSS YENİLDİ!' : 'BÖLÜM TAMAMLANDI!'}
            </h2>
          </div>
        </div>

        {/* Sculpted Stars Preview */}
        <div className="mt-2 flex items-center justify-center gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((idx) => {
            const earned = idx <= starsEarned;
            return (
              <Star
                key={idx}
                className={`h-5 w-5 transition-transform ${
                  earned
                    ? 'fill-[#F0BE52] text-[#281A0E] drop-shadow-[0_2px_0_rgba(14,20,18,0.75)]'
                    : 'fill-[#2B3B34] text-[#4E6458] opacity-55'
                }`}
              />
            );
          })}
        </div>

        {/* Smooth 2-second transition progress shimmer */}
        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full border border-[#4E685B] bg-[#14201C]">
          <div className="swamp-celebrate-progress h-full rounded-full bg-[#E8B84B]" />
        </div>
      </div>
    </div>
  );
}
