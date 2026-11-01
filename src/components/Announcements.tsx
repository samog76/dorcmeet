import { ArrowUpRight, Megaphone, PushPin } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import type { Announcement } from '../lib/announcements'
import { timeAgo } from '../lib/util'
import { Sheet } from './Sheet'

export function AnnouncementsSheet({ items, open, onClose, newSince }: { items: Announcement[]; open: boolean; onClose: () => void; newSince: string }) {
  const live = items.filter((a) => a.published)
  return (
    <Sheet open={open} onClose={onClose} title="Announcements">
      {live.length === 0 ? (
        <div className="py-10 text-center">
          <Megaphone size={28} className="mx-auto text-dusk-500" />
          <p className="mt-3 text-dusk-400">Nothing new yet. News and posters from dorcmeet will show up here.</p>
        </div>
      ) : (
        <ul className="space-y-4 pb-2">
          {live.map((a, i) => (
            <motion.li key={a.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 5) * 0.05 }} className="overflow-hidden rounded-card bg-surface shadow-[inset_0_0_0_1px_rgba(255,236,220,.08)]">
              {a.image_url && <img src={a.image_url} alt="" loading="lazy" className="block aspect-[4/5] w-full bg-night object-cover" />}
              <div className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-dusk-500">
                  {a.created_at > newSince && <span className="tag-gold">New</span>}
                  {a.pinned && <span className="inline-flex items-center gap-1 text-gold"><PushPin size={12} weight="fill" /> Pinned</span>}
                  <span>{timeAgo(a.created_at)}</span>
                </div>
                <h3 className="mt-1.5 font-display text-[24px] font-normal leading-[1.05]">{a.title}</h3>
                {a.body && <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-dusk-300">{a.body}</p>}
                {a.link_url && (a.link_url.startsWith('/') ? (
                  <Link to={a.link_url} onClick={onClose} className="btn-ghost mt-3 h-10 px-4 text-[13px]">Open <ArrowUpRight size={14} /></Link>
                ) : (
                  <a href={a.link_url} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-3 h-10 px-4 text-[13px]">Open <ArrowUpRight size={14} /></a>
                ))}
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
