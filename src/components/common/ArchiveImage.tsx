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
          'relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#F4EFFB] via-[#EEF3FC] to-[#F7F6FA] p-6 text-center ring-1 ring-inset ring-[#1D1F30]/[0.05] dark:from-[#211E35] dark:via-[#181A2A] dark:to-[#1C2136] dark:ring-white/[0.06]',
          aspectClass,
          className
        )}
      >
        <Theater className="mb-3 h-8 w-8 text-[#4A497A] opacity-80 dark:text-[#B9B4F4]" />
        <span className="text-[10px] font-semibold tracking-[0.16em] text-[#4D4C66] uppercase dark:text-[#C2C0D6]">
          {kicker}
        </span>
        <p className="mt-1.5 line-clamp-2 font-display text-lg font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
          {alt}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[#F5F3FA] ring-1 ring-inset ring-[#1D1F30]/[0.05] after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-[#EBF1FA]/12 after:via-transparent after:to-[#EAE5F5]/22 dark:bg-[#1E2033] dark:ring-white/[0.07] dark:after:from-[#181A2A]/12 dark:after:to-[#121320]/28',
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
        className="h-full w-full object-cover object-center saturate-[0.93] contrast-[1.02] transition-transform duration-500 ease-out group-hover:scale-[1.025]"
      />
    </div>
  );
}
