import { AnimatePresence, motion } from 'framer-motion'
import { ImagePlus, Loader2, Star, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { deletePhoto, uploadPhoto } from '../lib/photos'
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
      <div className="grid grid-cols-3 gap-3">
        <AnimatePresence>
          {photos.map((p, i) => (
            <motion.div
              key={p}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-card"
            >
              <img src={p} alt="" className="pointer-events-none h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">Main</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onChange([p, ...photos.filter((x) => x !== p)])}
                  className="absolute left-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 backdrop-blur hover:bg-gold hover:text-ink"
                  aria-label="Make main photo"
                >
                  <Star size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onChange(photos.filter((x) => x !== p))
                  deletePhoto(p)
                }}
                className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 backdrop-blur hover:bg-ember"
                aria-label="Remove photo"
              >
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {Array.from({ length: uploading }).map((_, i) => (
          <div key={`u${i}`} className="grid aspect-[3/4] place-items-center rounded-2xl border border-line bg-card">
            <Loader2 className="animate-spin text-mist" />
          </div>
        ))}
        {photos.length + uploading < MAX && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => input.current?.click()}
            className="grid aspect-[3/4] place-items-center rounded-2xl border-2 border-dashed border-white/15 bg-white/[0.02] text-mist transition hover:border-gold/50 hover:text-gold"
          >
            <span className="flex flex-col items-center gap-1 text-xs font-semibold">
              <ImagePlus size={24} /> Add
            </span>
          </motion.button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = '' }} />
      <p className="mt-2 text-xs text-mist">Tap ★ to make a photo your main one. Keep it modest — campus dress code vibes.</p>
    </div>
  )
}
