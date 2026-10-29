import { motion } from 'framer-motion'

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-[26px] w-[46px] shrink-0 rounded-[13px] transition-colors duration-300 ${checked ? 'bg-ember-grad' : 'bg-cream/10 shadow-[inset_0_0_0_1px_rgba(255,236,220,.12)]'}`}
    >
      <motion.span
        initial={false}
        animate={{ left: checked ? 22 : 2 }}
        transition={{ type: 'spring', stiffness: 520, damping: 22 }}
        className={`absolute top-[3px] h-5 w-5 rounded-full transition-colors duration-300 ${checked ? 'bg-cocoa' : 'bg-dusk-200'}`}
      />
    </button>
  )
}

export function SettingRow({ title, body, checked, onChange }: { title: string; body: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3.5 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 text-[13px] text-dusk-500">{body}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  )
}
