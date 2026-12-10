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
            'flex h-10 w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-[#131F22] placeholder:text-[#667578] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5657] disabled:cursor-not-allowed disabled:bg-[#EFECE4] disabled:opacity-60 dark:bg-[#152124] dark:text-[#F2F0EA] dark:placeholder:text-[#7E8E91] dark:disabled:bg-[#1C2A2D]',
            error
              ? 'border-[#8B2B2B] focus-visible:ring-[#8B2B2B] dark:border-[#D96B6B]'
              : 'border-[#D8D3C7] dark:border-[#2C3C40]',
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
            'flex min-h-[88px] w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#131F22] placeholder:text-[#667578] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5657] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#152124] dark:text-[#F2F0EA] dark:placeholder:text-[#7E8E91]',
            error
              ? 'border-[#8B2B2B] focus-visible:ring-[#8B2B2B] dark:border-[#D96B6B]'
              : 'border-[#D8D3C7] dark:border-[#2C3C40]',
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
