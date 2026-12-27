import { useState } from 'react';
import { Ticket } from 'lucide-react';

interface EventImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
  priority?: boolean;
}

export function EventImage({
  src,
  alt,
  title,
  className = '',
  priority = false,
}: EventImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFF8FE] dark:bg-[#14161C] text-[#475569] dark:text-[#94A3B8] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Ticket className="w-7 h-7 mb-1.5 opacity-60" strokeWidth={1.5} />
        <span className="font-display text-xs font-semibold text-[#0A0A0C] dark:text-white line-clamp-2 max-w-[24ch]">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
