import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Profile } from '../../lib/types'
import { ACTION_LABELS, type AdminAction } from '../../lib/admin'
import { ago } from '../../lib/util'
import { Spinner } from '../../components/Spinner'
import { Empty } from '../../components/Empty'

export default function Log() {
  const [rows, setRows] = useState<AdminAction[] | null>(null)
  const [people, setPeople] = useState<Map<string, Profile>>(new Map())

  useEffect(() => {
    supabase.from('admin_actions').select('*').order('created_at', { ascending: false }).limit(200).then(async ({ data }) => {
      const list = (data ?? []) as AdminAction[]
      const ids = [...new Set(list.flatMap((a) => [a.admin_id, a.target_user]).filter(Boolean) as string[])]
      const { data: ps } = ids.length ? await supabase.from('profiles').select('*').in('id', ids) : { data: [] }
      setPeople(new Map(((ps ?? []) as Profile[]).map((p) => [p.id, p])))
      setRows(list)
    })
  }, [])

  const name = (id: string | null) => (id ? people.get(id)?.first_name || 'a user' : 'someone')

  return (
    <div>
      <h1 className="h-display text-4xl sm:text-5xl">Audit log</h1>
      <p className="text-sm text-mist">Every admin action is recorded here and can’t be edited.</p>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty emoji="📜" title="No actions yet" body="Suspensions, report decisions and removals will show up here." />
      ) : (
        <ol className="relative mt-8 space-y-4 border-l border-line pl-6">
          {rows.map((a, i) => (
            <motion.li key={a.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }} className="relative">
              <span className={`absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-ink ${a.action === 'suspend' ? 'bg-ember' : a.action === 'unsuspend' ? 'bg-mint' : 'bg-gold'}`} />
              <p className="text-sm">
                <span className="font-semibold">{name(a.admin_id)}</span> <span className="text-mist">{(ACTION_LABELS[a.action] ?? a.action).toLowerCase()}</span>{' '}
                <span className="font-semibold">{a.action === 'remove_hangout' ? `${name(a.target_user)} (“${a.note}”)` : name(a.target_user)}</span>
              </p>
              {a.note && a.action !== 'remove_hangout' && <p className="mt-0.5 text-sm text-mist">“{a.note}”</p>}
              <p className="mt-0.5 text-xs text-mist/70">{ago(a.created_at)}</p>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  )
}
