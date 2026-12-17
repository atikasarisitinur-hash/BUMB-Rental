import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils.ts';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A497A] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'bg-[#4A497A] text-white shadow-xs hover:bg-[#5B5A91] active:bg-[#3A3963] dark:bg-[#8E89E6] dark:text-[#11121D] dark:hover:bg-[#A39FF0]',
        secondary:
          'bg-white/90 text-[#1D1F30] border border-[#DDD6EC] hover:bg-[#F3EEFA] dark:bg-[#212438] dark:text-[#F4F2FA] dark:border-[#343856] dark:hover:bg-[#2A2E47]',
        outline:
          'border border-[#4A497A]/40 bg-transparent text-[#4A497A] hover:bg-[#4A497A]/10 dark:text-[#B9B4F4] dark:border-[#8E89E6]/50 dark:hover:bg-[#8E89E6]/10',
        ghost:
          'bg-transparent text-[#4D4C66] hover:bg-[#F1ECF9] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:bg-[#212438] dark:hover:text-[#F4F2FA]',
        danger:
          'bg-[#8B2B2B] text-white hover:bg-[#732222] dark:bg-[#B44659] dark:hover:bg-[#9C384A]',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3 text-xs',
        lg: 'h-11 px-6 text-sm',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
