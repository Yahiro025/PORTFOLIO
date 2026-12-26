import type { OrbitCard } from '@/types'

// Where each square tile sits across its screenshot, so headlines survive the crop: 0 is the left edge, 0.5 the centre.
const CROPS: Record<string, number> = {
    'bantayog-d1': 0,
    'bikol-browse': 0.2,
    'bikol-word': 0.3,
    'clabs-dash': 0,
    'scholaraid-d1': 0.1,
    'tanglaw-d1': 0.1
}

// Pull request pages read from the left; every other screen is composed around its centre.
export const tileCrop = (card: OrbitCard): number => CROPS[card.id] ?? (card.prNumber ? 0 : 0.5)

// Square 512px crops of the orbit screenshots, cut at tileCrop.
export const tileSrc = (card: OrbitCard): string => card.src.replace('/orbit/', '/orbit/tile/')
