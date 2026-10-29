import { motion } from 'framer-motion'
import { CrownSimple } from '@phosphor-icons/react'
import { useId } from 'react'

export function LogoMark({ size = 28, animate = true }: { size?: number; animate?: boolean }) {
  // unique per instance: a hidden duplicate (e.g. desktop sidebar) would otherwise own the gradient
  const grad = `lg-ember-${useId().replace(/:/g, '')}`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF6B5B" />
          <stop offset="1" stopColor="#FFB547" />
        </linearGradient>
      </defs>
      {/* the two rings drift ±1.5px towards and away from each other every 3.2s */}
      <motion.circle
        cx="26" cy="32" r="13" fill="none" stroke={`url(#${grad})`} strokeWidth="4.5"
        animate={animate ? { x: [-1.5, 1.5, -1.5] } : undefined}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.circle
        cx="38" cy="32" r="13" fill="none" stroke="#FFB547" strokeWidth="4.5" opacity={0.9}
        animate={animate ? { x: [1.5, -1.5, 1.5] } : undefined}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      />
    </svg>
  )
}

/** "dorcmeet", with a small gold Plus tag raised after it for Plus members. */
export function Wordmark({ className = '', plus = false }: { className?: string; plus?: boolean }) {
  return (
    <span className={`inline-flex items-start font-display text-[25px] leading-none tracking-[-0.01em] ${className}`}>
      <span>
        dorc<span className="text-grad">meet</span>
      </span>
      {plus && (
        <span
          className="ml-1 mt-[-0.1em] inline-flex items-center gap-[3px] rounded-full bg-gold/15 px-[6px] py-[2px] font-sans text-[9px] font-semibold not-italic uppercase leading-none tracking-[0.14em] text-gold shadow-[inset_0_0_0_1px_rgba(255,181,71,.45),0_0_12px_-4px_#FFB547]"
          style={{ animation: 'badgePop .7s .2s both' }}
        >
          <CrownSimple size={9} weight="fill" /> Plus
        </span>
      )}
    </span>
  )
}
