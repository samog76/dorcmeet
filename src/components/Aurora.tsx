/**
 * The 2026 ground: two warm glows drifting slowly over the dusk background — ember top-left, gold on the
 * right. Plain CSS animations on soft radial gradients (no blur filter), so it stays cheap on budget phones.
 */
export function Aurora({ intensity = 1 }: { intensity?: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden" aria-hidden>
      <div
        className="absolute rounded-full will-change-transform"
        style={{ left: -180, top: -200, width: 560, height: 560, opacity: intensity, background: 'radial-gradient(circle, rgba(255,107,91,.42), transparent 70%)', animation: 'drift1 28s ease-in-out infinite' }}
      />
      <div
        className="absolute rounded-full will-change-transform"
        style={{ right: -220, top: '38%', width: 520, height: 520, opacity: intensity, background: 'radial-gradient(circle, rgba(255,181,71,.28), transparent 70%)', animation: 'drift2 34s ease-in-out infinite' }}
      />
    </div>
  )
}
