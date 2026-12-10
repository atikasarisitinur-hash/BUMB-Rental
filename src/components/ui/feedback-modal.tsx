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
      ? 'text-[#9B7542] dark:text-[#D8C6A2]'
      : 'text-[#356F70] dark:text-[#7BC0C2]';

  return (
    <Dialog open={state.open} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md p-7">
        <p className={`text-xs font-semibold tracking-[0.12em] uppercase ${accentColor}`}>
          {state.kicker}
        </p>
        <h3 className="mt-2.5 text-xl font-bold text-[#182326] dark:text-[#F2F0EA]">
          {state.title}
        </h3>
        <p className="mt-2.5 text-sm leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
          {state.description}
        </p>
        <p className="mt-5 border-t border-[#E2DDD1] pt-3 text-xs text-[#6C7B7E] dark:border-[#263539] dark:text-[#8B9A9D]">
          Tutup dialog dengan klik di luar area ini.
        </p>
      </DialogContent>
    </Dialog>
  );
}
