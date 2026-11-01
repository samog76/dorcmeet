import { Plus, Trash } from '@phosphor-icons/react'
import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { MAX_OWN, PACK, addOwnSticker, loadOwnStickers, packSrc, removeOwnSticker } from '../lib/stickers'
import { useToast } from '../context/ToastContext'
import { Sheet } from './Sheet'
import { Spinner } from './Spinner'

/** Pick a sticker to send: dorcmeet's pack, or your own made from a photo. */
export function StickerSheet({ open, uid, onClose, onPick }: { open: boolean; uid: string; onClose: () => void; onPick: (src: string) => void }) {
  const toast = useToast()
  const [tab, setTab] = useState<'pack' | 'mine'>('pack')
  const [mine, setMine] = useState<string[] | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open || tab !== 'mine' || mine) return
    loadOwnStickers(uid).then(setMine).catch(() => setMine([]))
  }, [open, tab, uid, mine])

  const add = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const url = await addOwnSticker(uid, file)
      setMine((m) => [url, ...(m ?? [])])
      toast('Sticker added', 'success')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
    if (picker.current) picker.current.value = ''
  }

  const remove = async (url: string) => {
    setMine((m) => m?.filter((x) => x !== url) ?? null)
    await removeOwnSticker(url).catch(() => toast('Couldn’t remove it. Try again.', 'error'))
  }

  const tile = 'relative grid aspect-square place-items-center rounded-[14px] transition hover:bg-cream/[0.06] active:scale-95'
  return (
    <Sheet open={open} onClose={onClose} title="Stickers">
      <div className="mb-4 flex items-center gap-2">
        {(['pack', 'mine'] as const).map((t) => (
          <button key={t} onClick={() => { setTab(t); setEditing(false) }} className={`chip ${tab === t ? 'chip-on' : ''}`}>{t === 'pack' ? 'dorcmeet' : 'Mine'}</button>
        ))}
        {tab === 'mine' && !!mine?.length && (
          <button onClick={() => setEditing((v) => !v)} className="ml-auto text-sm font-medium text-ember">{editing ? 'Done' : 'Edit'}</button>
        )}
      </div>

      {tab === 'pack' ? (
        <div className="grid grid-cols-4 gap-1.5">
          {PACK.map((s, i) => (
            <motion.button key={s.id} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 12) * 0.015 }} onClick={() => onPick(packSrc(s.id))} className={tile} aria-label={`Send “${s.label}” sticker`}>
              <img src={packSrc(s.id)} alt="" className="h-full w-full object-contain p-1" />
            </motion.button>
          ))}
        </div>
      ) : !mine ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {mine.length < MAX_OWN && (
              <button onClick={() => picker.current?.click()} disabled={busy} className={`${tile} border border-dashed border-line text-dusk-400 hover:text-ember`} aria-label="Add a sticker from a photo">
                {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-ember border-t-transparent" /> : <span className="flex flex-col items-center gap-1 text-[11px]"><Plus size={20} /> Add</span>}
              </button>
            )}
            {mine.map((url) => (
              <div key={url} className="relative">
                <button onClick={() => (editing ? remove(url) : onPick(url))} className={`${tile} w-full`} aria-label={editing ? 'Remove sticker' : 'Send sticker'}>
                  <img src={url} alt="" className={`h-full w-full rounded-[10px] object-contain p-1 ${editing ? 'opacity-50' : ''}`} />
                  {editing && <span className="absolute grid h-8 w-8 place-items-center rounded-full bg-ember text-cocoa"><Trash size={15} /></span>}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-dusk-500">
            {mine.length ? 'Tap one to send it. ' : 'Make stickers from your own photos. '}Keep them friendly: the person you send them to can report anything inappropriate.
          </p>
        </>
      )}
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => add(e.target.files?.[0])} />
    </Sheet>
  )
}
