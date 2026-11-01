export type Intent = 'friends' | 'study' | 'fellowship' | 'something_more'
export type Gender = 'male' | 'female'

export interface Prompt { q: string; a: string }

export interface Profile {
  id: string
  first_name: string
  alias: string
  bio: string
  gender: Gender | null
  interested_in: 'male' | 'female' | 'everyone'
  birth_year: number | null
  level: number | null
  faculty: string | null
  department: string | null
  hall: string | null
  /** main (Ilishan-Remo) or the Iperu-Remo campus; null for accounts made before we asked */
  campus: 'main' | 'iperu' | null
  intents: Intent[]
  interests: string[]
  prompts: Prompt[]
  photos: string[]
  verified: boolean
  blur_photos: boolean
  sabbath_mode: boolean
  suspended: boolean
  plus_until: string | null
  stealth: boolean
  onboarded: boolean
  last_seen: string
  created_at: string
}

export interface Match {
  id: string
  user_a: string
  user_b: string
  via_crush: boolean
  created_at: string
  last_message_at: string
}

export type MessageKind = 'text' | 'meetup' | 'call' | 'icebreaker' | 'sticker' | 'screenshot'

export interface Message {
  id: string
  match_id: string
  sender_id: string
  kind: MessageKind
  body: string
  meta: Record<string, unknown>
  /** the message this one answers (same chat) */
  reply_to?: string | null
  read_at: string | null
  created_at: string
}

export interface Hangout {
  id: string
  host_id: string
  title: string
  description: string
  category: 'study' | 'fellowship' | 'food' | 'sports' | 'chill' | 'creative'
  spot: string
  starts_at: string
  capacity: number
  created_at: string
}

export interface MatchWithPeer extends Match {
  peer: Profile
  last?: Message | null
  unread: number
}
