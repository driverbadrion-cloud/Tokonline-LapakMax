import React, { useState } from 'react';
import { Package } from 'lucide-react';
import { isValidImageSrc } from '../lib/utils';

interface AppImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackLabel?: string;
}

export const AppImage: React.FC<AppImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackClassName = 'w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 text-slate-400',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  if (!isValidImageSrc(src) || failed) {
    return (
      <div className={fallbackClassName} role="img" aria-label={alt}>
        <Package className="w-7 h-7 stroke-[1.5] text-slate-300" />
        {fallbackLabel && (
          <span className="mt-1 px-2 text-center text-[10px] font-medium text-slate-400 line-clamp-1">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src!}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
