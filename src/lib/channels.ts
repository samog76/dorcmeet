/* eslint-disable @typescript-eslint/no-explicit-any -- broadcast payloads are untyped JSON */
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

type Listener = (payload: any) => void

interface Entry {
  channel: RealtimeChannel
  refs: number
  listeners: Map<string, Set<Listener>>
  presence: Record<string, any>
  ready: Promise<void>
}

const entries = new Map<string, Entry>()

/**
 * One shared private broadcast channel per match. Chat (typing), calls (signalling)
 * and Precision Find all multiplex over it so we never join the same topic twice.
 */
export function acquireMatchChannel(matchId: string, me: string) {
  const topic = `match:${matchId}`
  let entry = entries.get(topic)
  if (!entry) {
    const channel = supabase.channel(topic, {
      config: { private: true, broadcast: { self: false, ack: false }, presence: { key: me } },
    })
    const listeners = new Map<string, Set<Listener>>()
    const e: Entry = { channel, refs: 0, listeners, presence: {}, ready: Promise.resolve() }
    const emit = (event: string, payload: any) => listeners.get(event)?.forEach((l) => l(payload))
    channel.on('broadcast', { event: '*' }, (msg) => emit(msg.event, msg.payload))
    channel.on('presence', { event: 'sync' }, () => {
      e.presence = channel.presenceState()
      emit('$presence', e.presence)
    })
    e.ready = new Promise<void>((resolve) => {
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve()
      })
    })
    entries.set(topic, e)
    entry = e
  }
  entry.refs++
  const ent = entry

  return {
    ready: ent.ready,
    on(event: string, cb: Listener) {
      if (!ent.listeners.has(event)) ent.listeners.set(event, new Set())
      ent.listeners.get(event)!.add(cb)
      if (event === '$presence') cb(ent.presence)
      return () => ent.listeners.get(event)?.delete(cb)
    },
    async send(event: string, payload: Record<string, unknown> = {}) {
      await ent.ready
      return ent.channel.send({ type: 'broadcast', event, payload: { ...payload, from: me } })
    },
    async track(state: Record<string, unknown>) {
      await ent.ready
      return ent.channel.track(state)
    },
    async untrack() {
      await ent.ready
      return ent.channel.untrack()
    },
    release() {
      ent.refs--
      if (ent.refs <= 0) {
        supabase.removeChannel(ent.channel)
        entries.delete(topic)
      }
    },
  }
}

export type MatchChannel = ReturnType<typeof acquireMatchChannel>
