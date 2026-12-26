import React, { useState } from 'react';
import { AVATAR_ASSETS, type AvatarMood } from '../shared/constants';

interface ShadowAvatarProps {
  mood: AvatarMood;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  lightMode?: boolean;
  name?: string;
}

const SIZE_CLASSES: Record<NonNullable<ShadowAvatarProps['size']>, string> = {
  sm: 'h-10 w-10 rounded-xl',
  md: 'h-20 w-20 rounded-2xl',
  lg: 'h-36 w-36 rounded-3xl',
  xl: 'h-48 w-48 sm:h-56 sm:w-56 rounded-3xl',
};

export const ShadowAvatar: React.FC<ShadowAvatarProps> = ({
  mood,
  size = 'md',
  lightMode = false,
  name = 'Vesper',
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = AVATAR_ASSETS[mood];
  const auraColor =
    mood === 'thinking'
      ? 'from-blue-500/40 via-indigo-500/30 to-transparent'
      : mood === 'speaking'
        ? 'from-violet-500/45 via-indigo-400/35 to-transparent'
        : 'from-indigo-500/25 via-slate-700/20 to-transparent';

  return (
    <div className={`relative shrink-0 ${SIZE_CLASSES[size]}`}>
      {!lightMode && size !== 'sm' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 rounded-[inherit] bg-gradient-to-t ${auraColor} blur-xl avatar-aura`}
        />
      )}
      <div
        className={`relative h-full w-full overflow-hidden rounded-[inherit] bg-gradient-to-b from-[#171D30] to-[#0B0E17] border border-white/[0.1]`}
      >
        {failedSrc === src ? (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-950 via-[#0E1322] to-[#090B12] text-indigo-200 font-display font-semibold text-lg">
            {name.slice(0, 1).toUpperCase()}
          </div>
        ) : (
          <img
            src={src}
            alt={`Awatar asystenta ${name}`}
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className="h-full w-full object-cover object-top transition-opacity duration-200"
          />
        )}
      </div>
    </div>
  );
};
