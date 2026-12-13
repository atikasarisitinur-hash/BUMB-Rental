import * as React from 'react';
import { Theater } from 'lucide-react';
import { cn } from '../../lib/utils.ts';

interface ArchiveImageProps {
  src?: string | null;
  alt: string;
  kicker?: string;
  className?: string;
  aspectClass?: string;
}

export function ArchiveImage({
  src,
  alt,
  kicker = 'BUMB RENTAL',
  className,
  aspectClass = 'aspect-[4/3]',
}: ArchiveImageProps) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#DCE7E5] via-[#EFECE3] to-[#D8C6A2]/50 p-6 text-center dark:from-[#1B2D2E] dark:via-[#162124] dark:to-[#29241B]',
          aspectClass,
          className
        )}
      >
        <Theater className="mb-3 h-8 w-8 text-[#356F70] opacity-75 dark:text-[#7BC0C2]" />
        <span className="text-[10px] font-semibold tracking-[0.16em] text-[#516063] uppercase dark:text-[#8B9A9D]">
          {kicker}
        </span>
        <p className="mt-1.5 line-clamp-2 font-display text-lg font-semibold text-[#182326] dark:text-[#F2F0EA]">
          {alt}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[#EFECE3] dark:bg-[#1D2B2E]',
        aspectClass,
        className
      )}
    >
      <img
        src={src}
        alt={alt}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}
