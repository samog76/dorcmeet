import { AnimatePresence, motion } from 'framer-motion'
import { BellRinging, CheckCircle, Eye, EyeSlash, ImageSquare, PushPin, Trash, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Announcement, createAnnouncement, deleteAnnouncement, loadAnnouncements, pushAnnouncement, updateAnnouncement, uploadAnnouncementImage } from '../../lib/announcements'
import { timeAgo } from '../../lib/util'
import { useToast } from '../../context/ToastContext'
import { Spinner } from '../../components/Spinner'
import { Empty } from '../../components/Empty'

// where a post's "Open" button can take students
const LINKS: [string, string][] = [['', 'No button'], ['/app/me', 'Their profile'], ['/app/plus', 'Plus'], ['/app/hangouts', 'Hangouts'], ['/app/map', 'Map'], ['/app/guide', 'Campus guide']]
const LINK_OK = /^(\/app[a-z0-9/_-]*|https:\/\/\S+)$/

/** Post posters and news to every student's bell. */
export default function AdminAnnouncements() {
  const toast = useToast()
  const [rows, setRows] = useState<Announcement[] | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [pinned, setPinned] = useState(false)
  const [notify, setNotify] = useState(true)
  const [sending, setSending] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  const load = useCallback(() => loadAnnouncements().then(setRows).catch((e) => toast((e as Error).message, 'error')), [toast])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const pick = (f: File | null) => {
    setFile(f)
    setPreview(f ? URL.createObjectURL(f) : '')
  }

  const post = async () => {
    if (!title.trim()) return toast('Give it a title', 'error')
    if (link && !LINK_OK.test(link)) return toast('Links must start with /app or https://', 'error')
    setBusy(true)
    try {
      const image_url = file ? await uploadAnnouncementImage(file) : null
      const id = await createAnnouncement({ title: title.trim(), body: body.trim(), image_url, link_url: link || null, pinned, published: true })
      if (notify) {
        try {
          const r = await pushAnnouncement(id)
          toast(`Posted, and sent to ${r.sent} ${r.sent === 1 ? 'phone' : 'phones'}`, 'success')
        } catch (e) {
          toast(`Posted to the bell, but ${(e as Error).message.toLowerCase()}`, 'error')
        }
      } else toast('Posted. Students will see it in their bell.', 'success')
      setTitle(''); setBody(''); setLink(''); setPinned(false); pick(null)
      load()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    setBusy(false)
  }

  const sendPush = async (a: Announcement) => {
    if (!confirm(`Send “${a.title}” to every student’s phone? Each post can only be sent once.`)) return
    setSending(a.id)
    try {
      const r = await pushAnnouncement(a.id)
      setRows((rs) => rs?.map((x) => (x.id === a.id ? { ...x, pushed_at: new Date().toISOString() } : x)) ?? null)
      toast(`Sent to ${r.sent} ${r.sent === 1 ? 'phone' : 'phones'}`, 'success')
    } catch (e) {
      toast((e as Error).message, 'error')
      load()
    }
    setSending(null)
  }

  const patch = async (a: Announcement, p: Partial<Announcement>) => {
    try {
      await updateAnnouncement(a.id, p)
      setRows((r) => r?.map((x) => (x.id === a.id ? { ...x, ...p } : x)) ?? null)
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const remove = async (a: Announcement) => {
    if (!confirm(`Delete “${a.title}”? It disappears from everyone’s bell.`)) return
    try {
      await deleteAnnouncement(a)
      setRows((r) => r?.filter((x) => x.id !== a.id) ?? null)
      toast('Deleted', 'success')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  return (
    <div>
      <h1 className="h-display text-4xl sm:text-5xl">Announcements</h1>
      <p className="text-sm text-mist">Posters and news for every student. They appear under the bell at the top right of the app.</p>

      <div className="card mt-6 grid gap-4 p-4 md:grid-cols-[180px_1fr]">
        <button type="button" onClick={() => picker.current?.click()} className="relative grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-cream/[0.03] text-mist hover:text-cream">
          {preview ? <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-2 text-sm"><ImageSquare size={26} /> Add a poster<br /><span className="text-xs">optional</span></span>}
          {preview && (
            <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); pick(null) }} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-ink/80 text-cream" aria-label="Remove image"><X size={14} /></span>
          )}
        </button>
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        <div className="flex flex-col gap-3">
          <input className="input h-11" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title, e.g. Add your photo 📸" maxLength={120} />
          <textarea className="input min-h-[110px] py-3" value={body} onChange={(e) => setBody(e.target.value)} placeholder="What do you want students to know?" maxLength={1500} />
          <div className="flex flex-wrap gap-2">
            {LINKS.map(([to, label]) => (
              <button key={label} type="button" onClick={() => setLink(to)} className={`chip ${link === to ? 'chip-on' : ''}`}>{label}</button>
            ))}
          </div>
          <input className="input h-10 text-sm" value={link} onChange={(e) => setLink(e.target.value.trim())} placeholder="…or a link: /app/… or https://…" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <label className="flex items-center gap-2 text-sm text-mist"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Also send to everyone’s phone</label>
              <label className="flex items-center gap-2 text-sm text-mist"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin to the top</label>
            </div>
            <button className="btn-primary h-11 px-6" disabled={busy || !title.trim()} onClick={post}>{busy ? 'Posting…' : 'Post to everyone'}</button>
          </div>
        </div>
      </div>

      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty emoji="📣" title="Nothing posted yet" body="Your first announcement will show up here." />
      ) : (
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <AnimatePresence>
            {rows.map((a) => (
              <motion.div key={a.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className={`card flex gap-4 p-4 ${a.published ? '' : 'opacity-60'}`}>
                {a.image_url ? <img src={a.image_url} alt="" className="aspect-[4/5] w-20 shrink-0 rounded-xl object-cover" /> : <span className="grid aspect-[4/5] w-20 shrink-0 place-items-center rounded-xl bg-cream/[0.05] text-2xl">📣</span>}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-xs text-mist">
                    {timeAgo(a.created_at)}
                    {a.pinned && <span className="inline-flex items-center gap-1 text-gold"><PushPin size={12} weight="fill" /> Pinned</span>}
                    {!a.published && <span className="chip py-0.5 text-[11px]">Hidden</span>}
                    {a.pushed_at && <span className="inline-flex items-center gap-1 text-mint"><CheckCircle size={12} weight="fill" /> Sent to phones</span>}
                  </p>
                  <p className="mt-1 font-semibold">{a.title}</p>
                  {a.body && <p className="mt-1 line-clamp-3 text-sm text-cream/80">{a.body}</p>}
                  {a.link_url && <p className="mt-1 truncate text-xs text-mist">Button → {a.link_url}</p>}
                  <div className="mt-3 flex gap-1">
                    <button onClick={() => patch(a, { published: !a.published })} className="btn-ghost h-9 px-3 text-xs">{a.published ? <><EyeSlash size={14} /> Hide</> : <><Eye size={14} /> Show</>}</button>
                    <button onClick={() => patch(a, { pinned: !a.pinned })} className="btn-ghost h-9 px-3 text-xs"><PushPin size={14} /> {a.pinned ? 'Unpin' : 'Pin'}</button>
                    {a.published && !a.pushed_at && (
                      <button onClick={() => sendPush(a)} disabled={sending === a.id} className="btn-ghost h-9 px-3 text-xs"><BellRinging size={14} /> {sending === a.id ? 'Sending…' : 'Send to phones'}</button>
                    )}
                    <button onClick={() => remove(a)} className="ml-auto grid h-9 w-9 place-items-center rounded-full text-mist hover:bg-ember/10 hover:text-ember" aria-label={`Delete ${a.title}`}><Trash size={16} /></button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
