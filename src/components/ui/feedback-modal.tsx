import { Dialog, DialogContent } from './dialog.tsx';

export interface FeedbackModalState {
  open: boolean;
  kicker: string;
  title: string;
  description: string;
  tone?: 'success' | 'info' | 'warning' | 'error';
}

export function FeedbackModal({
  state,
  onClose,
}: {
  state: FeedbackModalState;
  onClose: () => void;
}) {
  const accentColor =
    state.tone === 'error'
      ? 'text-[#8B2B2B] dark:text-[#F0AAAA]'
      : state.tone === 'warning'
      ? 'text-[#82629C] dark:text-[#DFBCEF]'
      : 'text-[#4A497A] dark:text-[#B9B4F4]';

  return (
    <Dialog open={state.open} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md p-7">
        <p className={`text-xs font-semibold tracking-[0.12em] uppercase ${accentColor}`}>
          {state.kicker}
        </p>
        <h3 className="mt-2.5 text-xl font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
          {state.title}
        </h3>
        <p className="mt-2.5 text-sm leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
          {state.description}
        </p>
        <p className="mt-5 border-t border-[#E5DFF2] pt-3 text-xs text-[#6C6B84] dark:border-[#2D3049] dark:text-[#9190AB]">
          Tutup dialog dengan klik di luar area ini.
        </p>
      </DialogContent>
    </Dialog>
  );
}
