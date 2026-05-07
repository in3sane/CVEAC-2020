'use client'

import { Crown, Sparkles, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

const PLAN_STYLES = {
  FREE: {
    label: 'Free',
    icon: Lock,
    className:
      'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700',
  },
  PRO: {
    label: 'Pro',
    icon: Sparkles,
    className:
      'bg-gradient-to-r from-violet-500/15 to-fuchsia-500/15 text-violet-700 dark:text-violet-300 border-violet-300/40',
  },
  PREMIUM: {
    label: 'Premium',
    icon: Crown,
    className:
      'bg-gradient-to-r from-amber-300/20 to-orange-400/20 text-amber-700 dark:text-amber-300 border-amber-300/40',
  },
}

export default function PlanBadge({ plan = 'FREE', className = '', size = 'sm' }) {
  const cfg = PLAN_STYLES[plan] || PLAN_STYLES.FREE
  const Icon = cfg.icon
  const text = size === 'lg' ? 'text-xs px-3 py-1' : 'text-[10px] px-2 py-0.5'
  const ic = size === 'lg' ? 'h-3 w-3' : 'h-2.5 w-2.5'
  return (
    <Badge
      variant="outline"
      className={`rounded-full font-semibold tracking-wide ${text} ${cfg.className} ${className}`}
    >
      <Icon className={`${ic} mr-1`} />
      {cfg.label}
    </Badge>
  )
}
