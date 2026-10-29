import type { Intent } from './types'

/** Campus centre (OpenStreetMap: Babcock University, Ilishan-Remo). */
export const CAMPUS_CENTER: [number, number] = [6.8921, 3.7232]

export type CampusId = 'main' | 'iperu'
/** Babcock has two campuses: the main one at Ilishan-Remo and the Iperu-Remo campus (Law & Security Studies), about 5 km west. */
export const CAMPUSES: Record<CampusId, { name: string; short: string; town: string; center: [number, number]; radius: number }> = {
  main: { name: 'Main campus', short: 'Main', town: 'Ilishan-Remo', center: CAMPUS_CENTER, radius: 1400 },
  iperu: { name: 'Iperu campus', short: 'Iperu', town: 'Iperu-Remo', center: [6.90585, 3.68365], radius: 450 },
}

export const INTENTS: { id: Intent; label: string; short: string; emoji: string; blurb: string }[] = [
  { id: 'friends', label: 'New friends', short: 'Friends', emoji: '🤝', blurb: 'Your people outside the hall' },
  { id: 'study', label: 'Study buddy', short: 'Study', emoji: '📚', blurb: 'Library dates, the academic kind' },
  { id: 'fellowship', label: 'Faith & fellowship', short: 'Fellowship', emoji: '🕊️', blurb: 'Vespers, choir, Bible study' },
  { id: 'something_more', label: 'Quietly curious', short: 'Something more', emoji: '🤫', blurb: 'Something more — kept between you two' },
]

/** Halls as listed on the university's Halls of Residence page, by campus. */
export const CAMPUS_HALLS: Record<CampusId, { male: string[]; female: string[] }> = {
  main: {
    male: ['Gideon Troopers', 'Winslow', 'Bethel Splendor', 'Samuel Akande', 'Neal Wilson', 'Nelson Mandela', 'Welch'],
    female: ['Felicia Adebisi Dada (FAD)', 'Queen Esther', 'Platinum', 'Ameyo Adadevoh', 'Havilah Gold', 'Crystal', 'White', 'Nyberg', 'Ogden'],
  },
  iperu: { male: ['Gamaliel'], female: ['Justice Deborah', 'Iperu Female'] },
}
export const HALLS = {
  male: [...CAMPUS_HALLS.main.male, ...CAMPUS_HALLS.iperu.male],
  female: [...CAMPUS_HALLS.main.female, ...CAMPUS_HALLS.iperu.female],
}
export const ALL_HALLS = [...HALLS.male, ...HALLS.female, 'Off-campus']

/** The halls to offer, narrowed by campus and gender when we know them. */
export function hallsFor(campus: CampusId | null | undefined, gender: 'male' | 'female' | null | undefined) {
  const sets = campus ? [CAMPUS_HALLS[campus]] : [CAMPUS_HALLS.main, CAMPUS_HALLS.iperu]
  return [...sets.flatMap((h) => (gender ? h[gender] : [...h.male, ...h.female])), 'Off-campus']
}

export const SCHOOLS = [
  'Computing & Engineering Sciences',
  'Education & Humanities',
  'Law & Security Studies',
  'Management Sciences',
  'Public & Allied Health',
  'Science & Technology',
  'Nursing Sciences',
  'Veronica Adeleke School of Social Sciences',
  'Ben Carson College of Health & Medical Sciences',
  'Postgraduate',
]

export const LEVELS = [100, 200, 300, 400, 500, 600]

export const INTERESTS = [
  'Afrobeats', 'Gospel', 'Choir', 'Spoken word', 'Football', 'Basketball', 'EA FC', 'Chess', 'Gym',
  'Coding', 'Startups', 'Design', 'Photography', 'Modest fashion', 'Thrifting', 'Nollywood', 'Anime',
  'K-drama', 'Reading', 'Debate', 'Mooting', 'Bible study', 'Volunteering', 'Dance', 'Content creation',
  'Jollof wars', 'Amala', 'Travel', 'Podcasts', 'Med school grind', 'Crypto', 'Painting', 'Music production',
]

export const PROMPT_QUESTIONS = [
  'My Sabbath afternoon usually looks like…',
  'The best spot to read on campus is…',
  'Cafeteria meal I will defend with my life…',
  'We’ll vibe if you…',
  'A green flag I look for…',
  'The gist in my hall right now…',
  'After Babcock, I’m going to…',
  'My most controversial campus opinion…',
  'Song that has been on repeat…',
]

export const ICEBREAKERS = [
  'Library or your room — where do you actually study?',
  'Rate the cafeteria today out of 10 🍽️',
  'What’s the most Babcock thing that has happened to you?',
  'Vespers playlist: what’s the one hymn that hits?',
  'Which hall has the best gist? Be honest.',
  'Hair pass drama: have you survived it? 😅',
  'If you could change one rule on campus, which one?',
  'Quick: Amphitheatre events or quiet evenings?',
  'What are you building / dreaming about after school?',
  'Jollof or fried rice — choose wisely.',
]

export interface Spot { id: string; name: string; hint: string; lat: number; lng: number; emoji: string }

/** Public, well-lit meet spots (coordinates from OpenStreetMap). */
export const SPOTS: Spot[] = [
  { id: 'library', name: 'Laz Otti Library', hint: 'Meet by the entrance', lat: 6.89216, lng: 3.72233, emoji: '📚' },
  { id: 'cafeteria', name: 'School Cafeteria', hint: 'Busy at meal times', lat: 6.89268, lng: 3.72361, emoji: '🍽️' },
  { id: 'amphitheatre', name: 'Amphitheatre', hint: 'Events & open air', lat: 6.89088, lng: 3.72242, emoji: '🎭' },
  { id: 'busa', name: 'BUSA', hint: 'Students’ Association', lat: 6.89211, lng: 3.72391, emoji: '🏛️' },
  { id: 'stadium', name: 'Babcock Stadium', hint: 'Evening jog or match', lat: 6.89472, lng: 3.7277, emoji: '🏟️' },
  { id: 'eah', name: 'EAH', hint: 'Lecture area', lat: 6.89023, lng: 3.72055, emoji: '🎓' },
  { id: 'senate', name: 'Senate Building', hint: 'Admin side', lat: 6.88884, lng: 3.72188, emoji: '🏢' },
]

export const HANGOUT_CATEGORIES = [
  { id: 'study', label: 'Study', emoji: '📚' },
  { id: 'fellowship', label: 'Fellowship', emoji: '🕊️' },
  { id: 'food', label: 'Food run', emoji: '🍛' },
  { id: 'sports', label: 'Sports', emoji: '⚽' },
  { id: 'chill', label: 'Chill', emoji: '🌙' },
  { id: 'creative', label: 'Creative', emoji: '🎨' },
] as const

export const CAMPUS_TIPS = [
  { title: 'Meet in public first', body: 'Library, Cafeteria, Amphitheatre — busy, well-lit, and normal places to be seen with a coursemate.', emoji: '🛡️' },
  { title: 'Keep it subtle', body: 'Quick Hide (tap the logo twice or press Esc) switches dorcmeet to a study planner instantly.', emoji: '🫥' },
  { title: 'Know the handbook', body: 'Dress code, curfew and conduct rules still apply off the app. Plan meetups that keep you out of trouble.', emoji: '📘' },
  { title: 'Sabbath mode', body: 'From Friday sunset to Saturday sunset, Discover rests by default. Chats still work. Turn it off in Settings.', emoji: '🕯️' },
  { title: 'Trust your gut', body: 'Block and report from any profile or chat. Reports are private — they never know it was you.', emoji: '🚩' },
  { title: 'Share your plan', body: 'Before a meetup, tell a roommate where you are going. Use Precision Find only with people you trust.', emoji: '📍' },
]
