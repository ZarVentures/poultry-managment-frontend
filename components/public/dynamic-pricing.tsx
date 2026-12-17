"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiBaseUrl } from "@/lib/api-base-url"
import { cn } from "@/lib/utils"
import { formatInr } from "@/components/public/pricing-data"

type Plan = {
  id: string
  name: string
  slug: string
  description?: string | null
  price: number
  yearlyPrice: number
  trialDays: number
  features: Array<string | { text: string; comingSoon?: boolean }>
  limits: Record<string, unknown>
  isRecommended?: boolean
}

export function DynamicPricing() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch(`${getApiBaseUrl()}/plans`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Plans could not be loaded.")
        return response.json()
      })
      .then((rows) => setPlans(Array.isArray(rows) ? rows : []))
      .catch((err) => setError(err instanceof Error ? err.message : "Plans could not be loaded."))
      .finally(() => setLoading(false))
  }, [])

  const loggedIn = typeof window !== "undefined" && Boolean(localStorage.getItem("token"))

  if (loading) {
    return <p className="text-center text-sm text-muted-foreground">Loading published plans…</p>
  }
  if (error) {
    return <p className="text-center text-sm text-destructive">{error}</p>
  }
  if (!plans.length) {
    return <p className="text-center text-sm text-muted-foreground">No published plans yet. Check back after the administrator publishes a catalogue.</p>
  }

  return (
    <div>
      <div className="mb-8 flex justify-center">
        <div className="flex rounded-full border border-border p-1">
          <button type="button" className={cn("rounded-full px-4 py-1.5 text-sm", cycle === "monthly" && "bg-primary text-primary-foreground")} onClick={() => setCycle("monthly")}>Monthly</button>
          <button type="button" className={cn("rounded-full px-4 py-1.5 text-sm", cycle === "yearly" && "bg-primary text-primary-foreground")} onClick={() => setCycle("yearly")}>Yearly</button>
        </div>
      </div>
      <div className={cn("mx-auto grid w-full gap-6", plans.length === 1 ? "max-w-md grid-cols-1" : "max-w-7xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-3")}>
        {plans.map((plan) => {
          const price = cycle === "yearly" ? plan.yearlyPrice : plan.price
          const href = loggedIn ? `/subscription?plan=${plan.id}` : "/signup"
          return (
            <div
              key={plan.id}
              className={cn(
                "relative flex h-full flex-col rounded-2xl border bg-card p-6 shadow-sm",
                plan.isRecommended ? "border-primary ring-2 ring-primary/20" : "border-border",
              )}
            >
              {plan.isRecommended && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Recommended</span>
              )}
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
              <div className="mt-6 text-4xl font-bold">{formatInr(Number(price || 0))}</div>
              <p className="mt-1 text-xs text-muted-foreground">/ {cycle} + GST</p>
              {plan.trialDays > 0 && <p className="mt-2 text-sm">{plan.trialDays}-day trial</p>}
              {plan.limits && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {plan.limits.users != null ? `${plan.limits.users} users` : "Users per plan limits"}
                  {plan.limits.shops != null ? ` · ${plan.limits.shops} shops` : ""}
                </p>
              )}
              <Button asChild className="mt-6 w-full" variant={plan.isRecommended ? "default" : "secondary"}>
                <Link href={href}>
                  Subscribe now {plan.isRecommended && <ArrowRight className="ml-1 h-4 w-4" />}
                </Link>
              </Button>
              <ul className="mt-6 space-y-3 text-sm">
                {(plan.features || []).map((feature) => {
                  const text = typeof feature === "string" ? feature : feature.text
                  return (
                    <li key={text} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Check className="h-3 w-3" />
                      </span>
                      <span className="text-muted-foreground">{text}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}
