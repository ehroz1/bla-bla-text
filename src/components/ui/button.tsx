import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { GlassButton, type GlassButtonSize } from '@/components/liquid-glass'
import { cn } from '@/lib/utils'

/*
 * One button API for the whole app. Solid actions (default, outline, secondary, destructive) are
 * liquid glass buttons (bilalgursen/liquid-glass, `GlassButton`, tinted material); ghost and link
 * stay quiet plain buttons for tiny inline actions.
 */

type Variant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'
type Size = 'default' | 'sm' | 'lg' | 'icon' | 'icon-sm'

const plainVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: '',
        destructive: '',
        outline: '',
        secondary: '',
        ghost: 'text-foreground/80 hover:bg-foreground/[0.06] hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 gap-1.5 px-3',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'size-10',
        'icon-sm': 'size-8',
      },
    },
    defaultVariants: { variant: 'ghost', size: 'default' },
  },
)

const TINT: Record<Exclude<Variant, 'ghost' | 'link'>, string> = {
  default: 'bg-brand text-white',
  destructive: 'bg-rose-600 text-white',
  outline: 'border border-black/10 bg-white text-neutral-900 dark:border-white/15 dark:bg-[#24212f] dark:text-white',
  secondary: 'bg-[#efeaff] text-[#3b2a99] dark:bg-[#2a2540] dark:text-white',
}

const GLASS_SIZE: Record<Size, GlassButtonSize> = { default: 'md', sm: 'sm', lg: 'lg', icon: 'md', 'icon-sm': 'sm' }
const ICON_ONLY: Partial<Record<Size, string>> = { icon: 'w-10 !px-0', 'icon-sm': 'w-8 !px-0' }

export interface ButtonProps extends Omit<React.ComponentProps<'button'>, 'ref'>, VariantProps<typeof plainVariants> {}

function isGlass(variant: Variant | null | undefined): variant is keyof typeof TINT {
  return variant !== 'ghost' && variant !== 'link'
}

export function Button({ className, variant = 'default', size = 'default', type = 'button', ...props }: ButtonProps) {
  if (isGlass(variant)) {
    const s = size ?? 'default'
    return (
      <GlassButton
        material="tinted"
        size={GLASS_SIZE[s]}
        type={type as 'button'}
        className={cn(TINT[variant], ICON_ONLY[s], className)}
        {...(props as Record<string, unknown>)}
      />
    )
  }
  return <button type={type} className={cn(plainVariants({ variant, size, className }))} {...props} />
}

export function ButtonLink({
  className,
  variant = 'default',
  size = 'default',
  children,
  ...props
}: React.ComponentProps<'a'> & VariantProps<typeof plainVariants>) {
  if (isGlass(variant)) {
    const s = size ?? 'default'
    return (
      <GlassButton material="tinted" size={GLASS_SIZE[s]} asChild className={cn(TINT[variant], ICON_ONLY[s], className)}>
        <a target="_blank" rel="noreferrer noopener" {...props}>
          {children}
        </a>
      </GlassButton>
    )
  }
  return (
    <a target="_blank" rel="noreferrer noopener" className={cn(plainVariants({ variant, size, className }))} {...props}>
      {children}
    </a>
  )
}
