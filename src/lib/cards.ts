export type CardKind =
  | 'points'
  | 'double'
  | 'shield'
  | 'trapHalf'
  | 'halve'
  | 'trapZero'
  | 'extraTurn'
  | 'steal'

export interface CardMeta {
  kind: CardKind
  label: string
  short: string
  emoji: string
  tone: 'gold' | 'pink' | 'green' | 'purple' | 'red' | 'redDark' | 'blue'
  /** number of copies in a standard 20-card shuffled deck */
  deckCount: number
  /** relative weight (fallback if ever rolled independently) */
  weight: number
  description: string
}

/**
 * Card catalogue for the "Mạo hiểm" (push-your-luck) phase.
 *
 * Standard 20-card Fisher-Yates shuffled deck:
 *  - 11 × Lá điểm (1–9): roundPoints += value                           (55%)
 *  -  2 × Lá Buff (×2):  roundPoints *= 2                               (10%)
 *  -  1 × Lá Khiên:      chặn 1 lần Bom / Bẫy tiếp theo                 ( 5%)
 *  -  2 × Lá Bẫy (1–5):  roundPoints = max(0, roundPoints - value)      (10%)
 *  -  1 × Lá Chia đôi:   roundPoints = floor(roundPoints / 2)           ( 5%)
 *  -  3 × Lá Bom (Nổ):   roundPoints = 0, kết thúc lượt ngay            (15%)
 */
export const DECK_SIZE = 20

export const CARD_META: Record<CardKind, CardMeta> = {
  points: {
    kind: 'points',
    label: 'Thẻ cộng điểm',
    short: 'Điểm 1-9',
    emoji: '🂠',
    tone: 'gold',
    deckCount: 11,
    weight: 55,
    description: 'Cộng ngẫu nhiên 1–9 điểm vào điểm vòng này.',
  },
  double: {
    kind: 'double',
    label: 'Buff nhân đôi x2',
    short: 'Buff x2',
    emoji: '⭐',
    tone: 'purple',
    deckCount: 2,
    weight: 10,
    description: 'Nhân đôi điểm tích lũy trong vòng này (roundPoints × 2).',
  },
  shield: {
    kind: 'shield',
    label: 'Khiên bảo vệ',
    short: 'Khiên',
    emoji: '🛡️',
    tone: 'blue',
    deckCount: 1,
    weight: 5,
    description: 'Nhận 1 Khiên — lần Bom / Bẫy tiếp theo sẽ bị chặn.',
  },
  trapHalf: {
    kind: 'trapHalf',
    label: 'Bẫy trừ điểm',
    short: 'Bẫy -1..5',
    emoji: '🪤',
    tone: 'red',
    deckCount: 2,
    weight: 10,
    description: 'Trừ ngẫu nhiên 1–5 điểm vòng này (tối thiểu 0), vẫn được rút tiếp.',
  },
  halve: {
    kind: 'halve',
    label: 'Chia đôi điểm /2',
    short: 'Chia đôi /2',
    emoji: '✂️',
    tone: 'pink',
    deckCount: 1,
    weight: 5,
    description: 'Chia đôi điểm tích lũy vòng này (roundPoints = floor(roundPoints / 2)), vẫn được rút tiếp.',
  },
  trapZero: {
    kind: 'trapZero',
    label: 'Bom nổ',
    short: 'Bom nổ',
    emoji: '💥',
    tone: 'redDark',
    deckCount: 3,
    weight: 15,
    description: 'Điểm vòng này về 0, kết thúc lượt ngay và chuyển lượt.',
  },
  extraTurn: {
    kind: 'extraTurn',
    label: 'Thêm lượt',
    short: 'Thêm lượt',
    emoji: '🔁',
    tone: 'green',
    deckCount: 0,
    weight: 0,
    description: 'Không dùng trong bộ luật 6 lá hiện tại.',
  },
  steal: {
    kind: 'steal',
    label: 'Trộm điểm',
    short: 'Trộm điểm',
    emoji: '🪄',
    tone: 'purple',
    deckCount: 0,
    weight: 0,
    description: 'Không dùng trong bộ luật 6 lá hiện tại.',
  },
}

/** Active card kinds in the 20-card push-your-luck deck. */
export const CARD_ORDER: CardKind[] = ['points', 'double', 'shield', 'trapHalf', 'halve', 'trapZero']

/** Point values shown by the "Điểm: 1-9" card artwork. */
export const POINT_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export const CARD_LABELS_VI: Record<CardKind, string> = {
  points: 'Thẻ điểm 1-9',
  double: 'Buff x2',
  shield: 'Khiên bảo vệ',
  trapHalf: 'Bẫy -1..5',
  halve: 'Chia đôi /2',
  trapZero: 'Bom nổ',
  extraTurn: 'Thêm lượt',
  steal: 'Trộm điểm',
}

export const BUFF_KINDS: CardKind[] = ['double', 'shield']
export const isTrap = (kind: CardKind) => kind === 'trapHalf' || kind === 'halve' || kind === 'trapZero'
export const isBuff = (kind: CardKind) => kind === 'double' || kind === 'shield'
