"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Button } from "@/components/ui/button"
import { subscriptionApi } from "@/lib/api"
import { openRazorpayCheckout } from "@/lib/razorpay-checkout"
import { formatInr } from "@/components/public/pricing-data"

type Plan = {
  id: string
  name: string
  description?: string
  price: number
  yearlyPrice: number
  currency: string
  billingCycle: string
  trialDays: number
  features: Array<string | { text: string }>
  limits: Record<string, unknown>
  isRecommended?: boolean
}

export default function SubscriptionPage() {
  return (
    <Suspense fallback={<DashboardLayout><div className="p-6 text-sm text-muted-foreground">Loading subscription…</div></DashboardLayout>}>
      <SubscriptionPageInner />
    </Suspense>
  )
}

function SubscriptionPageInner() {
  const params = useSearchParams()
  const [plans, setPlans] = useState<Plan[]>([])
  const [current, setCurrent] = useState<any>(null)
  const [payments, setPayments] = useState<any[]>([])
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  async function refresh() {
    setLoading(true)
    try {
      const [planRows, sub, history] = await Promise.all([
        subscriptionApi.listPlans(),
        subscriptionApi.current(),
        subscriptionApi.payments().catch(() => []),
      ])
      setPlans(planRows || [])
      setCurrent(sub)
      setPayments(history || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load subscription.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const selectedId = params.get("plan")

  const subscription = current?.subscription

  async function payFor(plan: Plan) {
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const checkout = await subscriptionApi.checkout(plan.id, cycle)
      const response = await openRazorpayCheckout({
        key: checkout.keyId,
        amount: checkout.amount,
        currency: checkout.currency || "INR",
        name: "Poultry Sathi",
        description: plan.name,
        order_id: checkout.orderId,
        subscription_id: checkout.razorpaySubscriptionId,
        prefill: {
          name: checkout.name,
          email: checkout.email,
          contact: checkout.phone,
        },
      })
      await subscriptionApi.verifyPayment(response)
      setMessage("Payment verified. Your subscription is now active.")
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment could not be completed.")
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    if (!window.confirm("Cancel this subscription at the end of the paid period?")) return
    setBusy(true)
    try {
      await subscriptionApi.cancel()
      setMessage("Subscription cancelled. Access continues until the current period ends.")
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to cancel.")
    } finally {
      setBusy(false)
    }
  }

  const visiblePlans = useMemo(
    () => (selectedId ? plans.filter((plan) => plan.id === selectedId) : plans),
    [plans, selectedId],
  )

  return (
    <DashboardLayout>
      <div className="space-y-8 p-6">
        <div>
          <h1 className="text-2xl font-semibold">Subscription</h1>
          <p className="text-sm text-muted-foreground">Current plan, billing dates, and published Poultry Sathi plans.</p>
        </div>

        {loading && <p className="text-sm text-muted-foreground">Loading subscription…</p>}
        {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {message && <p className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-sm">{message}</p>}

        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">My subscription</h2>
          {subscription ? (
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Plan</dt><dd>{subscription.plan?.name || subscription.planId}</dd></div>
              <div><dt className="text-muted-foreground">Status</dt><dd className="capitalize">{subscription.status}</dd></div>
              <div><dt className="text-muted-foreground">Start</dt><dd>{subscription.startDate ? new Date(subscription.startDate).toLocaleDateString() : "—"}</dd></div>
              <div><dt className="text-muted-foreground">Period end</dt><dd>{subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString() : "—"}</dd></div>
              <div><dt className="text-muted-foreground">Next billing</dt><dd>{subscription.nextBillingDate ? new Date(subscription.nextBillingDate).toLocaleDateString() : "—"}</dd></div>
              <div><dt className="text-muted-foreground">Shop status</dt><dd>{current?.tenantStatus || "—"}</dd></div>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No subscription yet. Choose a published plan below.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {subscription && ["active", "trialing", "past_due", "halted"].includes(subscription.status) && (
              <Button variant="outline" disabled={busy} onClick={cancel}>Cancel subscription</Button>
            )}
            <Button asChild variant="secondary"><Link href="/pricing">View public pricing</Link></Button>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Change or buy a plan</h2>
            <div className="flex rounded-full border p-1 text-sm">
              <button type="button" className={`rounded-full px-3 py-1 ${cycle === "monthly" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setCycle("monthly")}>Monthly</button>
              <button type="button" className={`rounded-full px-3 py-1 ${cycle === "yearly" ? "bg-primary text-primary-foreground" : ""}`} onClick={() => setCycle("yearly")}>Yearly</button>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visiblePlans.map((plan) => {
              const price = cycle === "yearly" ? plan.yearlyPrice : plan.price
              return (
                <article key={plan.id} className="flex flex-col rounded-2xl border bg-card p-5">
                  <h3 className="font-semibold">{plan.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
                  <p className="mt-4 text-3xl font-bold">{formatInr(price)}</p>
                  <p className="text-xs text-muted-foreground">/ {cycle} + GST</p>
                  {plan.trialDays > 0 && <p className="mt-2 text-xs">{plan.trialDays} day trial</p>}
                  <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                    {(plan.features || []).slice(0, 8).map((feature) => {
                      const text = typeof feature === "string" ? feature : feature.text
                      return <li key={text}>{text}</li>
                    })}
                  </ul>
                  <Button className="mt-4" disabled={busy} onClick={() => payFor(plan)}>
                    {busy ? "Processing…" : subscription ? "Upgrade / change" : "Subscribe now"}
                  </Button>
                </article>
              )
            })}
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-semibold">Payment history</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2">Date</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="py-2">{row.createdAt ? new Date(row.createdAt).toLocaleString() : "—"}</td>
                    <td>{formatInr((row.amount || 0) / 100)}</td>
                    <td className="capitalize">{row.paymentStatus}</td>
                    <td className="font-mono text-xs">{row.razorpayPaymentId || "—"}</td>
                  </tr>
                ))}
                {!payments.length && (
                  <tr><td className="py-3 text-muted-foreground" colSpan={4}>No payments yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardLayout>
  )
}
