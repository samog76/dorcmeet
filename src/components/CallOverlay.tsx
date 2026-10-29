import { AnimatePresence, motion } from 'framer-motion'
import { ArrowsClockwise, Microphone, MicrophoneSlash, Phone, PhoneDisconnect, VideoCamera, VideoCameraSlash } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useCall } from '../context/CallContext'
import { Avatar } from './Avatar'
import { displayName } from '../lib/util'
import { useDiscreet } from '../context/DiscreetContext'

function useTimer(startedAt: number | null) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!startedAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [startedAt])
  if (!startedAt) return null
  const s = Math.max(0, Math.floor((now - startedAt) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function VideoEl({ stream, muted, className, mirror }: { stream: MediaStream | null; muted?: boolean; className?: string; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted={muted} className={className} style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
}

function AudioEl({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream
  }, [stream])
  return <audio ref={ref} autoPlay />
}

export function CallOverlay() {
  const call = useCall()
  const { discreet } = useDiscreet()
  const timer = useTimer(call.startedAt)
  const boundary = useRef<HTMLDivElement>(null)
  const open = call.status !== 'idle' && call.peer
  const ringing = call.status === 'incoming' || call.status === 'outgoing'
  const hasRemoteVideo = call.video && call.remoteStream?.getVideoTracks().length

  const statusText = {
    idle: '',
    outgoing: 'Ringing…',
    incoming: call.video ? 'Incoming video call' : 'Incoming voice call',
    connecting: 'Connecting…',
    active: timer ?? 'Connected',
    ended: call.note ?? 'Call ended',
  }[call.status]

  return (
    <AnimatePresence>
      {open && call.peer && (
        <motion.div
          ref={boundary}
          className="fixed inset-0 z-[90] overflow-hidden bg-ink"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          role="dialog"
          aria-label="Call"
        >
          {/* background */}
          {hasRemoteVideo && call.status === 'active' ? (
            <VideoEl stream={call.remoteStream} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              {call.peer.photos[0] && !discreet && (
                <img src={call.peer.photos[0]} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-3xl" />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-ink/40 via-ink/70 to-ink" />
            </>
          )}
          {!call.video && <AudioEl stream={call.remoteStream} />}

          {/* identity */}
          <div className="relative z-10 flex h-full flex-col items-center px-6 pb-[calc(var(--safe-bottom)+32px)] pt-[calc(var(--safe-top)+64px)]">
            {!(hasRemoteVideo && call.status === 'active') && (
              <div className="relative mt-10 grid place-items-center">
                {ringing &&
                  [0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      className="absolute rounded-full border border-ember/50"
                      style={{ width: 150, height: 150 }}
                      animate={{ scale: [1, 2.4], opacity: [0.6, 0] }}
                      transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }}
                    />
                  ))}
                <motion.div animate={ringing ? { scale: [1, 1.04, 1] } : {}} transition={{ duration: 1.6, repeat: Infinity }}>
                  <Avatar profile={call.peer} size={150} ring blur={discreet} />
                </motion.div>
              </div>
            )}
            <h2 className="h-display mt-8 text-4xl drop-shadow">{discreet ? call.peer.alias || displayName(call.peer) : displayName(call.peer)}</h2>
            <motion.p key={statusText} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 font-medium tabular-nums text-cream/75">
              {statusText}
            </motion.p>

            <div className="flex-1" />

            {/* controls */}
            {call.status === 'incoming' ? (
              <div className="flex w-full max-w-xs items-center justify-between">
                <CallButton label="Decline" onClick={call.decline} className="bg-ember text-cream">
                  <PhoneDisconnect />
                </CallButton>
                <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>
                  <CallButton label="Accept" onClick={call.accept} className="bg-mint text-cocoa">
                    {call.video ? <VideoCamera /> : <Phone />}
                  </CallButton>
                </motion.div>
              </div>
            ) : call.status !== 'ended' ? (
              <div className="glass flex items-center gap-4 rounded-full px-4 py-3">
                <CallButton label={call.muted ? 'Unmute' : 'Mute'} onClick={call.toggleMute} small className={call.muted ? 'bg-cream text-cocoa' : 'bg-cream/10'}>
                  {call.muted ? <MicrophoneSlash /> : <Microphone />}
                </CallButton>
                {call.video && (
                  <>
                    <CallButton label={call.cameraOff ? 'Camera on' : 'Camera off'} onClick={call.toggleCamera} small className={call.cameraOff ? 'bg-cream text-cocoa' : 'bg-cream/10'}>
                      {call.cameraOff ? <VideoCameraSlash /> : <VideoCamera />}
                    </CallButton>
                    <CallButton label="Flip camera" onClick={call.flipCamera} small className="bg-cream/10">
                      <ArrowsClockwise />
                    </CallButton>
                  </>
                )}
                <CallButton label="Hang up" onClick={call.hangup} className="bg-ember text-cream">
                  <PhoneDisconnect />
                </CallButton>
              </div>
            ) : null}
          </div>

          {/* local preview */}
          {call.video && call.localStream && call.status !== 'incoming' && (
            <motion.div
              drag
              dragConstraints={boundary}
              dragMomentum={false}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute right-4 top-[calc(var(--safe-top)+16px)] z-20 h-44 w-32 cursor-grab overflow-hidden rounded-3xl border border-cream/20 bg-night shadow-card sm:h-56 sm:w-40"
            >
              <VideoEl stream={call.localStream} muted mirror className="h-full w-full object-cover" />
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function CallButton({ children, label, onClick, className = '', small }: { children: React.ReactNode; label: string; onClick: () => void; className?: string; small?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <motion.button
        whileTap={{ scale: 0.88 }}
        whileHover={{ scale: 1.06 }}
        onClick={onClick}
        aria-label={label}
        className={`grid place-items-center rounded-full shadow-card ${small ? 'h-14 w-14' : 'h-16 w-16'} ${className}`}
      >
        {children}
      </motion.button>
      {!small && <span className="text-xs text-cream/70">{label}</span>}
    </div>
  )
}
