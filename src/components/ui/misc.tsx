import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { GlassTabs } from '@/components/liquid-glass'
import { Switch as GlassSwitch } from '@/components/liquid-glass/controls/Switch'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-brand text-white',
        secondary: 'bg-foreground/[0.06] text-foreground/80',
        destructive: 'bg-destructive/10 text-destructive',
        success: 'bg-success/12 text-success',
        warning: 'bg-warning/14 text-warning',
        outline: 'border border-foreground/12 text-foreground/75',
        brand: 'bg-brand/12 text-brand',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

/** On/off: the liquid glass switch (its knob turns into a lens while it travels). */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  size = 'md',
}: {
  checked: boolean
  onCheckedChange: (v: boolean) => void
  className?: string
  id?: string
  disabled?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  return <GlassSwitch label="" size={size} color="#6b4bff" checked={checked} disabled={disabled} onChange={onCheckedChange} />
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('relative h-2 w-full overflow-hidden rounded-full bg-foreground/[0.07]', className)}>
      <div
        className="h-full w-full flex-1 rounded-full bg-gradient-to-r from-brand via-brand-2 to-brand-3 transition-all duration-500"
        style={{ transform: `translateX(-${100 - Math.max(0, Math.min(100, value))}%)` }}
      />
    </div>
  )
}

export function Separator({ className }: { className?: string }) {
  return <div role="separator" className={cn('h-px w-full shrink-0 bg-border', className)} />
}

const alertVariants = cva(
  'relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-2xl border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current',
  {
    variants: {
      variant: {
        default: 'bg-card text-card-foreground',
        destructive: 'border-destructive/25 bg-destructive/[0.06] text-destructive [&>div]:text-destructive/90',
        warning: 'border-warning/30 bg-warning/[0.07] text-warning [&>div]:text-foreground/80',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}

export function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('col-start-2 min-h-4 font-medium tracking-tight', className)} {...props} />
}

export function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed', className)}
      {...props}
    />
  )
}

/** Segmented control: liquid glass tabs, the selection travels as a lens. */
export function Tabs<T extends string>({
  value,
  onValueChange,
  items,
  className,
  size = 'md',
  label = 'Tabs',
}: {
  value: T
  onValueChange: (v: T) => void
  items: { value: T; label: React.ReactNode }[]
  className?: string
  size?: 'sm' | 'md' | 'lg'
  label?: string
}) {
  return <GlassTabs aria-label={label} size={size} value={value} onValueChange={onValueChange} options={items} className={className} />
}

export function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'pointer-events-none inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-sm bg-muted px-1 font-mono text-xs font-medium text-muted-foreground select-none',
        className,
      )}
      {...props}
    />
  )
}
