import { AnimatePresence, motion } from 'framer-motion'
import { CircleNotch, Plus, Star, X } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { uploadPhoto } from '../lib/photos'
import { useToast } from '../context/ToastContext'

const MAX = 6

export function PhotoGrid({ uid, photos, onChange }: { uid: string; photos: string[]; onChange: (p: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const toast = useToast()

  const pick = async (files: FileList | null) => {
    if (!files?.length) return
    const room = MAX - photos.length
    const list = Array.from(files).slice(0, room)
    setUploading(list.length)
    const next = [...photos]
    for (const f of list) {
      try {
        next.push(await uploadPhoto(uid, f))
        onChange([...next])
      } catch (e) {
        toast((e as Error).message || 'Upload failed', 'error')
      }
      setUploading((n) => n - 1)
    }
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        <AnimatePresence>
          {photos.map((p, i) => (
            <motion.div
              key={p}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="relative aspect-[3/4] overflow-hidden rounded-card bg-card shadow-[inset_0_0_0_1px_#433632]"
            >
              <img src={p} alt="" className="pointer-events-none h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-2 top-2 rounded-full bg-ink/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-gold backdrop-blur">Main</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onChange([p, ...photos.filter((x) => x !== p)])}
                  className="absolute left-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-ink/70 backdrop-blur hover:bg-gold hover:text-cocoa"
                  aria-label="Make main photo"
                >
                  <Star size={13} />
                </button>
              )}
              <button
                type="button"
                // the file is deleted once the profile saves without it, so leaving without saving keeps it
                onClick={() => onChange(photos.filter((x) => x !== p))}
                className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-ink/70 backdrop-blur hover:bg-ember hover:text-cocoa"
                aria-label="Remove photo"
              >
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {Array.from({ length: uploading }).map((_, i) => (
          <div key={`u${i}`} className="grid aspect-[3/4] place-items-center rounded-card bg-card shadow-[inset_0_0_0_1px_#433632]">
            <CircleNotch className="animate-spin text-gold" />
          </div>
        ))}
        {Array.from({ length: Math.max(0, MAX - photos.length - uploading) }).map((_, i) => (
          <motion.button
            key={`e${i}`}
            type="button"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05, type: 'spring', stiffness: 380, damping: 18 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => input.current?.click()}
            className={`grid aspect-[3/4] place-items-center rounded-card shadow-[inset_0_0_0_1px_#433632] transition hover:text-gold hover:shadow-[inset_0_0_0_1px_#9C6A1E] ${i === 0 ? 'text-dusk-400' : 'text-dusk-600'}`}
            aria-label="Add photo"
          >
            <Plus size={22} />
          </motion.button>
        ))}
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = '' }} />
      <p className="mt-2.5 text-xs text-dusk-500">Tap ★ to make a photo your main one. Keep it modest — campus dress code vibes.</p>
    </div>
  )
}
