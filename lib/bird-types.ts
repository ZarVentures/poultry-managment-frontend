export const BIRD_TYPES = [
  { value: 'broiler', label: 'Broiler' },
  { value: 'layer', label: 'Layer' },
  { value: 'cockrail', label: 'Cockrail' },
  { value: 'kadaknath', label: 'Kadaknath' },
  { value: 'desi', label: 'Desi' },
  { value: 'parent', label: 'Parent' },
] as const

export type BirdType = (typeof BIRD_TYPES)[number]['value']

export const DEFAULT_BIRD_TYPE: BirdType = 'broiler'

export type BirdTypeTone = {
  text: string
  chip: string
  dot: string
  trigger: string
  panel: string
  header: string
  title: string
  printBg: string
  printFg: string
}

const BIRD_TYPE_ALIASES: Record<string, BirdType> = {
  broiler: 'broiler',
  layer: 'layer',
  cockrail: 'cockrail',
  cockerel: 'cockrail',
  kadaknath: 'kadaknath',
  desi: 'desi',
  country: 'desi',
  parent: 'parent',
}

const BIRD_TYPE_TONES: Record<BirdType, BirdTypeTone> = {
  broiler: {
    text: '!text-amber-700 dark:!text-amber-400',
    chip: 'border-amber-200 bg-amber-100 !text-amber-800 dark:border-amber-800 dark:bg-amber-500/15 dark:!text-amber-300',
    dot: 'bg-amber-500',
    trigger: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100',
    panel: 'border-amber-200 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/20',
    header: 'border-amber-100 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30',
    title: 'text-amber-900 dark:text-amber-200',
    printBg: '#fef3c7',
    printFg: '#78350f',
  },
  layer: {
    text: '!text-sky-700 dark:!text-sky-400',
    chip: 'border-sky-200 bg-sky-100 !text-sky-800 dark:border-sky-800 dark:bg-sky-500/15 dark:!text-sky-300',
    dot: 'bg-sky-500',
    trigger: 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-700 dark:bg-sky-950/30 dark:text-sky-100',
    panel: 'border-sky-200 bg-sky-50/80 dark:border-sky-800 dark:bg-sky-950/20',
    header: 'border-sky-100 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30',
    title: 'text-sky-900 dark:text-sky-200',
    printBg: '#e0f2fe',
    printFg: '#0c4a6e',
  },
  cockrail: {
    text: '!text-violet-700 dark:!text-violet-400',
    chip: 'border-violet-200 bg-violet-100 !text-violet-800 dark:border-violet-800 dark:bg-violet-500/15 dark:!text-violet-300',
    dot: 'bg-violet-500',
    trigger: 'border-violet-300 bg-violet-50 text-violet-950 dark:border-violet-700 dark:bg-violet-950/30 dark:text-violet-100',
    panel: 'border-violet-200 bg-violet-50/80 dark:border-violet-800 dark:bg-violet-950/20',
    header: 'border-violet-100 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/30',
    title: 'text-violet-900 dark:text-violet-200',
    printBg: '#ede9fe',
    printFg: '#4c1d95',
  },
  kadaknath: {
    text: '!text-slate-800 dark:!text-slate-200',
    chip: 'border-slate-300 bg-slate-200 !text-slate-900 dark:border-slate-600 dark:bg-slate-500/20 dark:!text-slate-100',
    dot: 'bg-slate-700 dark:bg-slate-300',
    trigger: 'border-slate-400 bg-slate-100 text-slate-950 dark:border-slate-500 dark:bg-slate-900/50 dark:text-slate-100',
    panel: 'border-slate-300 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-900/30',
    header: 'border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900/40',
    title: 'text-slate-900 dark:text-slate-100',
    printBg: '#e2e8f0',
    printFg: '#1e293b',
  },
  desi: {
    text: '!text-lime-700 dark:!text-lime-400',
    chip: 'border-lime-200 bg-lime-100 !text-lime-800 dark:border-lime-800 dark:bg-lime-500/15 dark:!text-lime-300',
    dot: 'bg-lime-600',
    trigger: 'border-lime-300 bg-lime-50 text-lime-950 dark:border-lime-700 dark:bg-lime-950/30 dark:text-lime-100',
    panel: 'border-lime-200 bg-lime-50/80 dark:border-lime-800 dark:bg-lime-950/20',
    header: 'border-lime-100 bg-lime-50 dark:border-lime-900 dark:bg-lime-950/30',
    title: 'text-lime-900 dark:text-lime-200',
    printBg: '#ecfccb',
    printFg: '#3f6212',
  },
  parent: {
    text: '!text-rose-700 dark:!text-rose-400',
    chip: 'border-rose-200 bg-rose-100 !text-rose-800 dark:border-rose-800 dark:bg-rose-500/15 dark:!text-rose-300',
    dot: 'bg-rose-500',
    trigger: 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/30 dark:text-rose-100',
    panel: 'border-rose-200 bg-rose-50/80 dark:border-rose-800 dark:bg-rose-950/20',
    header: 'border-rose-100 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30',
    title: 'text-rose-900 dark:text-rose-200',
    printBg: '#ffe4e6',
    printFg: '#9f1239',
  },
}

export function normalizeBirdTypeUi(value?: string | null): BirdType {
  const slug = String(value || '').trim().toLowerCase()
  if (BIRD_TYPE_ALIASES[slug]) return BIRD_TYPE_ALIASES[slug]
  return BIRD_TYPES.some((t) => t.value === slug) ? (slug as BirdType) : DEFAULT_BIRD_TYPE
}

export function birdTypeLabel(value?: string | null): string {
  const found = BIRD_TYPES.find((t) => t.value === normalizeBirdTypeUi(value))
  return found?.label || 'Broiler'
}

export function birdTypeTone(value?: string | null): BirdTypeTone {
  return BIRD_TYPE_TONES[normalizeBirdTypeUi(value)]
}

export function birdTypePrintBadge(value?: string | null): string {
  const tone = birdTypeTone(value)
  const label = birdTypeLabel(normalizeBirdTypeUi(value))
  return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${tone.printBg};color:${tone.printFg};font-weight:700;">${label}</span>`
}
