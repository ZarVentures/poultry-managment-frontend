import { birdTypeLabel, birdTypeTone } from "@/lib/bird-types"
import { cn } from "@/lib/utils"

export function BirdTypeBadge({
  value,
  className,
}: {
  value?: string | null
  className?: string
}) {
  const tone = birdTypeTone(value)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold",
        tone.chip,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", tone.dot)} />
      {birdTypeLabel(value)}
    </span>
  )
}

export function BirdTypeOption({ value }: { value?: string | null }) {
  const tone = birdTypeTone(value)
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold", tone.text)}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", tone.dot)} />
      {birdTypeLabel(value)}
    </span>
  )
}
