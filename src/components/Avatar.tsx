import clsx from 'clsx'
import type { Profile } from '../lib/types'
import { initials, isOnline, toneFor } from '../lib/util'

interface Props {
  profile: Pick<Profile, 'id' | 'first_name' | 'alias' | 'photos' | 'last_seen' | 'blur_photos'>
  size?: number
  blur?: boolean
  ring?: boolean
  showOnline?: boolean
  className?: string
  /** shares a view-transition name so the avatar glides between screens (one per page) */
  vt?: boolean
}

export function Avatar({ profile, size = 48, blur, ring, showOnline, className, vt }: Props) {
  const photo = profile.photos?.[0]
  return (
    <div className={clsx('relative shrink-0', className)} style={{ width: size, height: size, viewTransitionName: vt ? `peer-${profile.id.slice(-12)}` : undefined }}>
      <div
        className={clsx('h-full w-full overflow-hidden rounded-full', ring && 'bg-ember-grad p-[2px]')}
      >
        <div className={clsx('h-full w-full overflow-hidden rounded-full bg-night', ring && 'ring-2 ring-ink')}>
          {photo ? (
            <img
              src={photo}
              alt=""
              loading="lazy"
              className={clsx('h-full w-full object-cover transition', blur && 'scale-110 blur-md')}
            />
          ) : (
            <div
              className={clsx('grid h-full w-full place-items-center font-medium text-cream', blur && 'blur-[6px]')}
              style={{ background: toneFor(profile.id), fontSize: Math.round(size * 0.42) }}
            >
              {initials(profile)}
            </div>
          )}
        </div>
      </div>
      {showOnline && isOnline(profile) && (
        <span
          className="absolute bottom-0 right-0 block rounded-full bg-mint shadow-[0_0_0_2.5px_#1F1517]"
          style={{ width: Math.max(10, Math.round(size * 0.22)), height: Math.max(10, Math.round(size * 0.22)) }}
        />
      )}
    </div>
  )
}
