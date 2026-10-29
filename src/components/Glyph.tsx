import {
  Bank, Basketball, Bed, Bird, BookOpen, Books, BowlFood, Briefcase, Buildings, ChatCircle, Check, Church, Confetti, CreditCard,
  EnvelopeSimpleOpen, Hourglass, MagnifyingGlass, Scroll,
  EyeSlash, Flag, ForkKnife, GraduationCap, HandWaving, Handshake, House, Laptop, MapPin, MaskHappy, Microscope, Moon, MoonStars,
  Palette, Receipt, ShieldCheck, ShoppingBag, SoccerBall, Sparkle, StarFour, Student, Tree, type Icon, type IconWeight,
} from '@phosphor-icons/react'

/**
 * The app's data (intents, hangout categories, campus places, tips) still carries an emoji per item so it
 * reads well in plain text — notifications, <option>s, the admin view. In the UI, each one is drawn as its
 * Phosphor icon instead (the 2026 icon map). Unknown emoji fall back to the emoji itself.
 */
const MAP: Record<string, Icon> = {
  // intents
  '🤝': Handshake, '📚': Books, '🕊️': Bird, '🤫': MoonStars,
  // hangout categories
  '🍛': BowlFood, '⚽': SoccerBall, '🌙': Moon, '🎨': Palette,
  // campus places
  '🍽️': ForkKnife, '🎭': MaskHappy, '🏛️': Bank, '🏟️': SoccerBall, '🎓': GraduationCap, '🏢': Buildings, '🏠': House, '⛪': Church,
  '💼': Briefcase, '💻': Laptop, '🧾': Receipt, '🔬': Microscope, '🛍️': ShoppingBag, '🏦': Bank, '🛎️': Bed, '🏫': Student,
  '🏀': Basketball, '🌳': Tree,
  // guide tips
  '🛡️': ShieldCheck, '🫥': EyeSlash, '📘': BookOpen, '🕯️': Moon, '🚩': Flag, '📍': MapPin,
  // UI
  '🎉': Confetti, '💌': EnvelopeSimpleOpen, '✦': Sparkle, '👋': HandWaving, '✓': Check,
  // empty states
  '🪩': Confetti, '💳': CreditCard, '📜': Scroll, '🔎': MagnifyingGlass, '💬': ChatCircle, '⏳': Hourglass,
}

/** Secret crush is a filled four-point star everywhere (not the 🤫 intent icon). */
export const CrushStar = StarFour

export function Glyph({ e, size = 16, weight = 'regular', className }: { e: string; size?: number; weight?: IconWeight; className?: string }) {
  const I = MAP[e]
  if (!I) return <span className={className}>{e}</span>
  return <I size={size} weight={weight} className={className} aria-hidden />
}
