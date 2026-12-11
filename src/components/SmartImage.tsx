import { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SmartImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function SmartImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  width,
  height,
  loading = 'lazy',
  fetchPriority,
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full bg-gradient-to-br from-[#F4F7FC] via-[#E8EFFA] to-[#DBE7F8] dark:from-[#131C2E] dark:via-[#172337] dark:to-[#1D2C46] flex flex-col items-center justify-center p-6 text-center text-[#2370F4] dark:text-[#60A5FA]"
      >
        <Sparkles className="w-6 h-6 mb-2 opacity-60" aria-hidden="true" />
        <span className="text-xs tracking-wide text-[#526075] dark:text-[#94A3B8] line-clamp-2 max-w-[180px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
