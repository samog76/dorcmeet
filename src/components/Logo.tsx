import { motion } from 'framer-motion'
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
      <motion.circle
        cx="26" cy="32" r="13" fill="none" stroke={`url(#${grad})`} strokeWidth="5"
        animate={animate ? { x: [-2, 1, -2] } : undefined}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.circle
        cx="38" cy="32" r="13" fill="none" stroke="#8B7CFF" strokeWidth="5" opacity={0.9}
        animate={animate ? { x: [2, -1, 2] } : undefined}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display text-[1.65rem] leading-none tracking-tight ${className}`}>
      dorc<span className="italic text-grad">meet</span>
    </span>
  )
}
