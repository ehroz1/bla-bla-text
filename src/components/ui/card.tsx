import * as React from 'react'
import { cn } from '@/lib/utils'

/** A plain frosted panel. The glass is for the controls inside; panels stay calm. */
export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('panel flex flex-col gap-5 py-6 text-card-foreground', className)} {...props} />
}

export function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('grid auto-rows-min items-start gap-1.5 px-5 sm:px-6', className)} {...props} />
}

export function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('text-[17px] leading-snug font-semibold tracking-tight', className)} {...props} />
}

export function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('text-sm leading-relaxed text-muted-foreground', className)} {...props} />
}

export function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('px-5 sm:px-6', className)} {...props} />
}

export function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex items-center px-5 sm:px-6', className)} {...props} />
}
