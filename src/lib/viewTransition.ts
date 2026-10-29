import { flushSync } from 'react-dom'

/**
 * Screen changes through the View Transitions API (dorcmeet 2026). The CSS in index.css animates the
 * `screen` layer according to `html[data-vt]`: tabs rise in place, chats and Find push in from the right,
 * going back pops out to the right. The tab bar and top bar carry their own transition names, so they
 * stay still while the screen changes. Browsers without the API just navigate.
 */
export type VtKind = 'tab' | 'push' | 'pop'

type Doc = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> } }

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function withViewTransition(kind: VtKind, update: () => void) {
  const doc = document as Doc
  if (!doc.startViewTransition || reduced()) {
    update()
    return
  }
  const root = document.documentElement
  root.dataset.vt = kind
  // flushSync: the new screen must be in the DOM before the API takes its "after" snapshot
  const vt = doc.startViewTransition(() => flushSync(update))
  const done = () => {
    if (root.dataset.vt === kind) delete root.dataset.vt
  }
  vt.ready.catch(() => {})
  vt.updateCallbackDone.catch(() => {})
  vt.finished.catch(() => {}).finally(done)
}

/** chat and Find are "pushed" screens; leaving them is a "pop" */
const PUSHED = /^\/app\/(chat|find)\//

export function kindFor(from: string, to: string): VtKind {
  if (PUSHED.test(to) && !PUSHED.test(from)) return 'push'
  if (PUSHED.test(to) && PUSHED.test(from)) return to.startsWith('/app/find/') ? 'push' : 'pop'
  if (PUSHED.test(from)) return 'pop'
  return 'tab'
}
