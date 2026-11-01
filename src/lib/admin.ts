import { supabase } from './supabase'

/** Chart series colours validated for the dark surface (#181526): lightness band, CVD and contrast all pass. */
export const SERIES = { amber: '#CF7A2A', iris: '#8576F5' }

export interface Overview {
  users: number
  onboarded: number
  active_24h: number
  online_now: number
  new_7d: number
  suspended: number
  matches: number
  messages: number
  messages_24h: number
  hangouts_upcoming: number
  open_reports: number
  plus_active: number
  revenue_kobo: number
  revenue_30d_kobo: number
  series: { day: string; signups: number; matches: number }[]
  levels: { label: string; value: number }[]
  intents: { label: string; value: number }[]
  gender: { label: string; value: number }[]
}

export interface AdminUser {
  id: string
  email: string
  first_name: string
  alias: string
  gender: string | null
  level: number | null
  faculty: string | null
  department: string | null
  hall: string | null
  photo: string | null
  verified: boolean
  onboarded: boolean
  suspended: boolean
  is_admin: boolean
  last_seen: string
  created_at: string
  reports_against: number
  matches: number
  plus_until: string | null
  /** free, weekly, monthly, monthly_auto, or custom (an admin-set end date) */
  plan: string
  plan_by_admin: boolean
  renew_status: string | null
  total: number
}

export type PlanChoice = 'free' | 'weekly' | 'monthly' | 'custom'
export const PLAN_LABEL: Record<string, string> = {
  free: 'Free',
  weekly: 'Weekly',
  monthly: 'Monthly',
  monthly_auto: 'Monthly · auto-renew',
  custom: 'Custom',
}
export const RENEW_LABEL: Record<string, string> = {
  active: 'Auto-renew on',
  attention: 'Renewal failed',
  'non-renewing': 'Auto-renew off',
  pending: 'Auto-renew starting',
  cancelled: 'Auto-renew cancelled',
  completed: 'Auto-renew ended',
}

export interface AdminReport {
  id: string
  reason: string
  details: string
  status: 'open' | 'dismissed' | 'actioned'
  admin_note: string
  created_at: string
  resolved_at: string | null
  reporter_id: string
  reporter_name: string | null
  reporter_email: string
  reporter_photo: string | null
  reported_id: string
  reported_name: string | null
  reported_email: string
  reported_photo: string | null
  reported_suspended: boolean
  reports_against: number
}

export interface AdminAction {
  id: string
  admin_id: string | null
  action: string
  target_user: string | null
  target_report: string | null
  note: string
  created_at: string
}

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data as T
}

export const adminApi = {
  overview: async () => unwrap<Overview>(await supabase.rpc('admin_overview')),
  users: async (search: string, filter: string, offset = 0) =>
    unwrap<AdminUser[]>(await supabase.rpc('admin_users', { p_search: search, p_filter: filter, p_limit: 50, p_offset: offset })),
  reports: async (status: string) => unwrap<AdminReport[]>(await supabase.rpc('admin_reports', { p_status: status })),
  setSuspended: async (target: string, value: boolean, note = '') =>
    unwrap(await supabase.rpc('admin_set_suspended', { target, value, note })),
  resolveReport: async (report: string, outcome: 'dismissed' | 'actioned', note = '') =>
    unwrap(await supabase.rpc('admin_resolve_report', { report, outcome, note })),
  grant: async (email: string) => unwrap(await supabase.rpc('admin_grant', { p_email: email })),
  setPlus: async (target: string, plan: PlanChoice, until: string | null, note = '') =>
    unwrap<string | null>(await supabase.rpc('admin_set_plus', { target, p_plan: plan, p_until: until, note })),
  /** corrects a student's gender (they can't change it themselves after onboarding) */
  setGender: async (target: string, gender: 'male' | 'female', note = '') =>
    unwrap(await supabase.rpc('admin_set_gender', { target, p_gender: gender, note })),
  /** sends a student a warning they must acknowledge (closes the report it came from, if any) */
  warn: async (target: string, message: string, reason = '', report: string | null = null) =>
    unwrap<string>(await supabase.rpc('admin_warn', { target, p_message: message, p_reason: reason, p_report: report })),
  /** warnings already sent, per student */
  warnings: async (ids: string[]) => {
    if (!ids.length) return new Map<string, { count: number; last: string }>()
    const { data } = await supabase.from('warnings').select('user_id, created_at').in('user_id', ids).order('created_at', { ascending: false })
    const out = new Map<string, { count: number; last: string }>()
    for (const w of (data ?? []) as { user_id: string; created_at: string }[]) {
      const cur = out.get(w.user_id)
      out.set(w.user_id, { count: (cur?.count ?? 0) + 1, last: cur?.last ?? w.created_at })
    }
    return out
  },
  /** networks a student requested sign-in codes from, and how many other emails used each */
  userIps: async (target: string) => unwrap<UserIp[]>(await supabase.rpc('admin_user_ips', { target })),
  blockIp: async (ip: string, days: number, target: string, note = '') =>
    unwrap<string>(await supabase.rpc('admin_block_ip', { p_ip: ip, p_days: days, target, note })),
  unblockIp: async (ip: string, target: string) => unwrap(await supabase.rpc('admin_unblock_ip', { p_ip: ip, target })),
  /** turns off a student's Paystack auto-renew (Plus they've paid for stays) */
  cancelRenew: async (target: string) => {
    const { error } = await supabase.functions.invoke('billing', { body: { action: 'admin_cancel', target } })
    if (error) throw new Error('Couldn’t turn off their auto-renew. Try again.')
  },
}

export interface UserIp { ip: string; last_used: string; uses: number; other_emails: number; blocked_until: string | null }

export const ACTION_LABELS: Record<string, string> = {
  suspend: 'Suspended',
  unsuspend: 'Restored',
  report_dismissed: 'Dismissed report on',
  report_actioned: 'Actioned report on',
  grant_admin: 'Made admin',
  remove_hangout: 'Removed hangout by',
  plus_set: 'Changed the plan of',
  plus_removed: 'Ended Plus for',
  renew_cancelled: 'Turned off auto-renew for',
  gender_set: 'Changed the gender of',
  warned: 'Warned',
  ip_blocked: 'Blocked a network used by',
  ip_unblocked: 'Unblocked a network used by',
}
