import * as React from 'react'
import { cn } from '@/lib/utils'

const field =
  'w-full min-w-0 rounded-xl border border-transparent bg-[rgb(120_120_128/0.1)] text-base outline-none transition-[color,box-shadow,border-color] placeholder:text-muted-foreground focus-visible:border-brand/50 focus-visible:ring-4 focus-visible:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[rgb(120_120_128/0.24)]'

export function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(field, 'flex h-11 px-4 py-1', 'aria-invalid:border-destructive aria-invalid:ring-destructive/20', className)}
      {...props}
    />
  )
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea className={cn(field, 'flex field-sizing-content min-h-20 px-4 py-3', className)} {...props} />
}

export function NativeSelect({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select
        className={cn(
          field,
          'flex h-11 cursor-pointer appearance-none truncate py-1 pr-10 pl-4 [&>option]:bg-popover [&>option]:text-popover-foreground',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  )
}

export function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return <label className={cn('flex items-center gap-2 text-sm leading-none font-medium select-none', className)} {...props} />
}
