import { motion } from 'framer-motion'

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-dusk-400">
      <div className="relative h-12 w-12">
        {[0, 1].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-0 rounded-full border-[3px]"
            style={{ borderColor: i ? '#FFB547' : '#FF6B5B', borderTopColor: 'transparent', borderRightColor: 'transparent' }}
            animate={{ rotate: i ? -360 : 360 }}
            transition={{ duration: i ? 1.4 : 1, repeat: Infinity, ease: 'linear' }}
          />
        ))}
      </div>
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}

export function FullScreenSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center bg-ink">
      <Spinner />
    </div>
  )
}
