import clsx from 'clsx'
import type { Profile } from '../lib/types'
import { hueFor, initials, isOnline } from '../lib/util'

interface Props {
  profile: Pick<Profile, 'id' | 'first_name' | 'alias' | 'photos' | 'last_seen' | 'blur_photos'>
  size?: number
  blur?: boolean
  ring?: boolean
  showOnline?: boolean
  className?: string
}

export function Avatar({ profile, size = 48, blur, ring, showOnline, className }: Props) {
  const photo = profile.photos?.[0]
  const hue = hueFor(profile.id)
  return (
    <div className={clsx('relative shrink-0', className)} style={{ width: size, height: size }}>
      <div
        className={clsx('h-full w-full overflow-hidden rounded-full', ring && 'p-[2px] bg-ember-grad')}
      >
        <div className="h-full w-full overflow-hidden rounded-full bg-night">
          {photo ? (
            <img
              src={photo}
              alt=""
              loading="lazy"
              className={clsx('h-full w-full object-cover transition', blur && 'scale-110 blur-md')}
            />
          ) : (
            <div
              className="grid h-full w-full place-items-center font-display text-white"
              style={{
                background: `linear-gradient(135deg, hsl(${hue} 70% 55%), hsl(${(hue + 50) % 360} 70% 40%))`,
                fontSize: size * 0.42,
              }}
            >
              {initials(profile)}
            </div>
          )}
        </div>
      </div>
      {showOnline && isOnline(profile) && (
        <span
          className="absolute bottom-0 right-0 block rounded-full border-2 border-ink bg-mint"
          style={{ width: Math.max(10, size * 0.24), height: Math.max(10, size * 0.24) }}
        />
      )}
    </div>
  )
}
