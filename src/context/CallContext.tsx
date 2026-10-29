import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { acquireMatchChannel, type MatchChannel } from '../lib/channels'
import type { Message, Profile } from '../lib/types'
import { useAuth } from './AuthContext'
import { useInbox } from './InboxContext'
import { useToast } from './ToastContext'

export type CallStatus = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active' | 'ended'

export interface CallState {
  status: CallStatus
  matchId: string | null
  peer: Profile | null
  video: boolean
  callId: string | null
  startedAt: number | null
  note: string | null
}

interface CallApi extends CallState {
  localStream: MediaStream | null
  remoteStream: MediaStream | null
  muted: boolean
  cameraOff: boolean
  start: (matchId: string, peer: Profile, video: boolean) => Promise<void>
  accept: () => Promise<void>
  decline: () => Promise<void>
  hangup: () => void
  toggleMute: () => void
  toggleCamera: () => void
  flipCamera: () => Promise<void>
}

const RING_WINDOW = 40_000
const idle: CallState = { status: 'idle', matchId: null, peer: null, video: false, callId: null, startedAt: null, note: null }

function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
  const turn = import.meta.env.VITE_TURN_URL as string | undefined
  if (turn) {
    servers.push({
      urls: turn.split(','),
      username: import.meta.env.VITE_TURN_USERNAME as string,
      credential: import.meta.env.VITE_TURN_CREDENTIAL as string,
    })
  }
  return servers
}

/**
 * One shared audio context, unlocked by the first tap anywhere: iOS keeps a context created outside a
 * user gesture silent, and an incoming call never arrives during one.
 */
let audio: AudioContext | null = null
function unlockAudio() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch {
    /* no WebAudio */
  }
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlockAudio, { once: true, capture: true })
  document.addEventListener('keydown', unlockAudio, { once: true, capture: true })
}

/** Soft two-tone ring using WebAudio — no asset needed. */
function makeRinger() {
  let timer: ReturnType<typeof setInterval> | null = null
  const beep = () => {
    const ctx = audio
    if (!ctx || ctx.state !== 'running') {
      navigator.vibrate?.([200, 100, 200])
      return
    }
    const t = ctx.currentTime
    ;[0, 0.22].forEach((offset, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = i ? 660 : 880
      g.gain.setValueAtTime(0.0001, t + offset)
      g.gain.exponentialRampToValueAtTime(0.12, t + offset + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.2)
      o.connect(g).connect(ctx.destination)
      o.start(t + offset)
      o.stop(t + offset + 0.22)
    })
    navigator.vibrate?.([200, 100, 200])
  }
  return {
    start() {
      unlockAudio()
      beep()
      timer = setInterval(beep, 1800)
    },
    stop() {
      if (timer) clearInterval(timer)
      timer = null
    },
  }
}

const Ctx = createContext<CallApi | null>(null)

/** Waits for the call channel to connect, but gives up instead of hanging on "Ringing…" forever. */
const connected = (ready: Promise<void>, ms = 10_000) =>
  Promise.race([ready.then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), ms))])

export function CallProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const me = session?.user.id
  const { onMessage, matches } = useInbox()
  const toast = useToast()
  const [state, setState] = useState<CallState>(idle)
  const [localStream, setLocal] = useState<MediaStream | null>(null)
  const [remoteStream, setRemote] = useState<MediaStream | null>(null)
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)

  const stateRef = useRef(state)
  stateRef.current = state
  // lets the app-update reload (main.tsx) wait until the call is over
  useEffect(() => {
    ;(window as Window & { dmInCall?: boolean }).dmInCall = state.status !== 'idle' && state.status !== 'ended'
  }, [state.status])
  const pc = useRef<RTCPeerConnection | null>(null)
  const chan = useRef<MatchChannel | null>(null)
  const offs = useRef<(() => void)[]>([])
  const pendingIce = useRef<RTCIceCandidateInit[]>([])
  const localRef = useRef<MediaStream | null>(null)
  const ringer = useRef(makeRinger())
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const facing = useRef<'user' | 'environment'>('user')
  const matchesRef = useRef(matches)
  matchesRef.current = matches
  // bumped on every hang-up/teardown; a step that finishes after one (a permission prompt answered
  // late, a slow channel) sees the change and backs out instead of carrying on with no call on screen
  const gen = useRef(0)

  const cleanup = useCallback((note: string | null) => {
    gen.current++
    ringer.current.stop()
    if (timeout.current) clearTimeout(timeout.current)
    offs.current.forEach((f) => f())
    offs.current = []
    pc.current?.close()
    pc.current = null
    localRef.current?.getTracks().forEach((t) => t.stop())
    localRef.current = null
    setLocal(null)
    setRemote(null)
    chan.current?.release()
    chan.current = null
    pendingIce.current = []
    setMuted(false)
    setCameraOff(false)
    if (stateRef.current.status !== 'idle') {
      setState((s) => ({ ...s, status: 'ended', note }))
      setTimeout(() => setState((s) => (s.status === 'ended' ? idle : s)), 1600)
    }
  }, [])

  /** Mic/camera for the call; null if the call was hung up while the permission prompt was open. */
  const getMedia = async (video: boolean, my: number) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: video ? { facingMode: facing.current, width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    })
    if (my !== gen.current) {
      stream.getTracks().forEach((t) => t.stop())
      return null
    }
    localRef.current = stream
    setLocal(stream)
    return stream
  }

  const createPeer = (callId: string) => {
    const peer = new RTCPeerConnection({ iceServers: iceServers() })
    localRef.current?.getTracks().forEach((t) => peer.addTrack(t, localRef.current!))
    const remote = new MediaStream()
    setRemote(remote)
    peer.ontrack = (e) => {
      e.streams[0]?.getTracks().forEach((t) => remote.addTrack(t))
      setRemote(new MediaStream(remote.getTracks()))
    }
    peer.onicecandidate = (e) => {
      if (e.candidate) chan.current?.send('call:ice', { callId, candidate: e.candidate.toJSON() })
    }
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') {
        setState((s) => ({ ...s, status: 'active', startedAt: s.startedAt ?? Date.now() }))
      } else if (peer.connectionState === 'failed') {
        chan.current?.send('call:hangup', { callId })
        cleanup('Connection failed')
      }
    }
    pc.current = peer
    return peer
  }

  const flushIce = async () => {
    const peer = pc.current
    if (!peer?.remoteDescription) return
    for (const c of pendingIce.current.splice(0)) await peer.addIceCandidate(c).catch(() => {})
  }

  const wireCommon = (ch: MatchChannel, callId: string) => {
    offs.current.push(
      ch.on('call:ice', async (p) => {
        if (p.callId !== callId) return
        pendingIce.current.push(p.candidate)
        await flushIce()
      }),
      ch.on('call:hangup', (p) => p.callId === callId && cleanup('Call ended')),
      ch.on('call:cancel', (p) => p.callId === callId && cleanup('Missed call')),
    )
  }

  const start = useCallback(
    async (matchId: string, peer: Profile, video: boolean) => {
      if (!me || stateRef.current.status !== 'idle') return
      const callId = crypto.randomUUID()
      setState({ status: 'outgoing', matchId, peer, video, callId, startedAt: null, note: null })
      const my = gen.current
      try {
        if (!(await getMedia(video, my))) return
      } catch {
        toast('Allow microphone' + (video ? ' & camera' : '') + ' access to call', 'error')
        setState(idle)
        return
      }
      const ch = acquireMatchChannel(matchId, me)
      chan.current = ch
      wireCommon(ch, callId)
      offs.current.push(
        ch.on('call:ready', async (p) => {
          if (p.callId !== callId || pc.current) return
          if (timeout.current) clearTimeout(timeout.current)
          setState((s) => ({ ...s, status: 'connecting' }))
          const peerConn = createPeer(callId)
          const offer = await peerConn.createOffer()
          await peerConn.setLocalDescription(offer)
          ch.send('call:sdp', { callId, sdp: offer })
        }),
        ch.on('call:sdp', async (p) => {
          if (p.callId !== callId || p.sdp?.type !== 'answer' || !pc.current) return
          await pc.current.setRemoteDescription(p.sdp)
          await flushIce()
        }),
        ch.on('call:decline', (p) => p.callId === callId && cleanup('Busy right now')),
      )
      if (!(await connected(ch.ready))) {
        if (my === gen.current) {
          toast('Couldn’t connect the call — check your connection.', 'error')
          cleanup(null)
        }
        return
      }
      if (my !== gen.current) return
      const { error } = await supabase.from('messages').insert({
        match_id: matchId,
        sender_id: me,
        kind: 'call',
        body: video ? 'Video call' : 'Voice call',
        meta: { call_id: callId, video },
      })
      if (error) {
        toast('Could not start the call', 'error')
        cleanup(null)
        return
      }
      if (my !== gen.current) {
        // hung up while the call was being placed: stop their phone ringing
        const c = acquireMatchChannel(matchId, me)
        c.send('call:cancel', { callId }).finally(() => c.release())
        return
      }
      timeout.current = setTimeout(() => {
        if (stateRef.current.status === 'outgoing') {
          ch.send('call:cancel', { callId })
          cleanup('No answer')
        }
      }, RING_WINDOW)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, cleanup, toast],
  )

  // incoming calls arrive as `call` messages over the inbox stream
  useEffect(() => {
    if (!me) return
    return onMessage((m: Message) => {
      if (m.kind !== 'call' || m.sender_id === me) return
      if (Date.now() - new Date(m.created_at).getTime() > RING_WINDOW) return
      const match = matchesRef.current.find((x) => x.id === m.match_id)
      if (!match) return
      const callId = String(m.meta.call_id)
      if (stateRef.current.status !== 'idle') {
        // already on a call: politely decline
        const ch = acquireMatchChannel(m.match_id, me)
        ch.send('call:decline', { callId }).finally(() => ch.release())
        return
      }
      setState({ status: 'incoming', matchId: m.match_id, peer: match.peer, video: !!m.meta.video, callId, startedAt: null, note: null })
      ringer.current.start()
      const ch = acquireMatchChannel(m.match_id, me)
      chan.current = ch
      wireCommon(ch, callId)
      timeout.current = setTimeout(() => {
        if (stateRef.current.status === 'incoming') cleanup('Missed call')
      }, RING_WINDOW)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, onMessage, cleanup])

  const accept = useCallback(async () => {
    const s = stateRef.current
    const ch = chan.current
    if (s.status !== 'incoming' || !ch || !s.callId) return
    ringer.current.stop()
    if (timeout.current) clearTimeout(timeout.current)
    setState((x) => ({ ...x, status: 'connecting' }))
    const my = gen.current
    try {
      if (!(await getMedia(s.video, my))) return
    } catch {
      toast('Allow microphone' + (s.video ? ' & camera' : '') + ' access to answer', 'error')
      ch.send('call:decline', { callId: s.callId })
      cleanup(null)
      return
    }
    const callId = s.callId
    offs.current.push(
      ch.on('call:sdp', async (p) => {
        if (p.callId !== callId || p.sdp?.type !== 'offer') return
        const peerConn = pc.current ?? createPeer(callId)
        await peerConn.setRemoteDescription(p.sdp)
        await flushIce()
        const answer = await peerConn.createAnswer()
        await peerConn.setLocalDescription(answer)
        ch.send('call:sdp', { callId, sdp: answer })
      }),
    )
    if (!(await connected(ch.ready)) || my !== gen.current) {
      if (my === gen.current) cleanup('Couldn’t connect')
      return
    }
    ch.send('call:ready', { callId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanup, toast])

  const decline = useCallback(async () => {
    const s = stateRef.current
    if (s.callId) await chan.current?.send('call:decline', { callId: s.callId })
    cleanup(null)
  }, [cleanup])

  const hangup = useCallback(() => {
    const s = stateRef.current
    if (s.callId) chan.current?.send(s.status === 'outgoing' ? 'call:cancel' : 'call:hangup', { callId: s.callId })
    cleanup('Call ended')
  }, [cleanup])

  const toggleMute = useCallback(() => {
    const track = localRef.current?.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    setMuted(!track.enabled)
  }, [])

  const toggleCamera = useCallback(() => {
    const track = localRef.current?.getVideoTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    setCameraOff(!track.enabled)
  }, [])

  const flipCamera = useCallback(async () => {
    const stream = localRef.current
    const old = stream?.getVideoTracks()[0]
    if (!stream || !old) return
    facing.current = facing.current === 'user' ? 'environment' : 'user'
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing.current } })
      const track = fresh.getVideoTracks()[0]
      const sender = pc.current?.getSenders().find((x) => x.track?.kind === 'video')
      await sender?.replaceTrack(track)
      stream.removeTrack(old)
      old.stop()
      stream.addTrack(track)
      setLocal(new MediaStream(stream.getTracks()))
    } catch {
      facing.current = facing.current === 'user' ? 'environment' : 'user'
    }
  }, [])

  useEffect(() => () => cleanup(null), [cleanup])

  return (
    <Ctx.Provider
      value={{ ...state, localStream, remoteStream, muted, cameraOff, start, accept, decline, hangup, toggleMute, toggleCamera, flipCamera }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useCall() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useCall outside provider')
  return v
}
