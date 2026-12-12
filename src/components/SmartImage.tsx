import { useEffect, useState } from 'react';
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

function normalizeStorefrontImageUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.replace(
    /^https?:\/\/(?:www\.)?kirasecretskincare1\.com(\/wp-(?:content|includes)\/)/i,
    'https://wp.kirasecretskincare1.com$1'
  );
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
  const resolvedSrc = normalizeStorefrontImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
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
      src={resolvedSrc}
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
