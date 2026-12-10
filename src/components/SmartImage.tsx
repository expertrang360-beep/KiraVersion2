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
        className="w-full h-full bg-gradient-to-br from-[#F3EFE9] via-[#EAE3D8] to-[#E2D8C8] dark:from-[#1B1815] dark:via-[#221E1A] dark:to-[#2B2520] flex flex-col items-center justify-center p-6 text-center text-[#7C5C3E] dark:text-[#C7A07A]"
      >
        <Sparkles className="w-6 h-6 mb-2 opacity-60" aria-hidden="true" />
        <span className="text-xs tracking-wide text-[#57534E] dark:text-[#B5ABA0] line-clamp-2 max-w-[180px]">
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
