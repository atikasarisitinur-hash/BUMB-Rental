import * as React from 'react';
import { cn } from '../../lib/utils.ts';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <div className="w-full">
        <input
          ref={ref}
          className={cn(
            'flex h-10 w-full rounded-lg border bg-white/95 px-3.5 py-2 text-sm text-[#1D1F30] placeholder:text-[#6C6B84] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A497A] disabled:cursor-not-allowed disabled:bg-[#F1ECF9] disabled:opacity-60 dark:bg-[#181A2A] dark:text-[#F4F2FA] dark:placeholder:text-[#9190AB] dark:focus-visible:ring-[#8E89E6] dark:disabled:bg-[#212438]',
            error
              ? 'border-[#8B2B2B] focus-visible:ring-[#8B2B2B] dark:border-[#D96B6B]'
              : 'border-[#DCD6EC] dark:border-[#323654]',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="mt-1.5 text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = 'Input';

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <div className="w-full">
        <textarea
          ref={ref}
          className={cn(
            'flex min-h-[88px] w-full rounded-lg border bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1F30] placeholder:text-[#6C6B84] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A497A] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#181A2A] dark:text-[#F4F2FA] dark:placeholder:text-[#9190AB] dark:focus-visible:ring-[#8E89E6]',
            error
              ? 'border-[#8B2B2B] focus-visible:ring-[#8B2B2B] dark:border-[#D96B6B]'
              : 'border-[#DCD6EC] dark:border-[#323654]',
            className
          )}
          {...props}
        />
        {error ? (
          <p className="mt-1.5 text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';
