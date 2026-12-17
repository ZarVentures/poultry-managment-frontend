"use client"

import Link from "next/link"
import { ArrowRight, Info } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Faq } from "@/components/public/faq"
import { DynamicPricing } from "@/components/public/dynamic-pricing"
import { Reveal } from "@/components/public/reveal"
import { SectionHeading } from "@/components/public/section-heading"
import { ADD_ONS, BENEFITS, PRICING_FAQS } from "@/components/public/pricing-data"

const PRICING_NOTES = [
  "Basic, Advance and Premium do not include the same limits or features.",
  "Items marked Coming Soon are not available yet.",
  "Extra users, extra godowns and on-site training are optional add-ons. Availability depends on the selected plan and product limits.",
]

export default function PricingPage() {
  return (
    <div className="overflow-hidden">
      <section className="px-4 pb-16 pt-16 sm:px-6 sm:pt-24 lg:px-8">
        <div
          className="pointer-events-none absolute inset-0 -z-10 h-[420px]"
          style={{
            background:
              "radial-gradient(600px circle at 50% 0%, hsla(142, 76%, 36%, 0.12), transparent 55%)",
          }}
        />
        <Reveal className="mx-auto max-w-3xl text-center">
          <SectionHeading
            eyebrow="Smart Business Management for Poultry Traders"
            title="Simple, Transparent Pricing for Your Growing Business"
            subtitle="Choose the right Poultry Sathi plan for your business. Manage purchases, sales, stock, payments and reports from one platform."
          />
          <p className="mt-4 text-sm text-muted-foreground">All prices exclude 18% GST.</p>
        </Reveal>

        <Reveal delay={0.15} className="mt-12">
          <DynamicPricing />
        </Reveal>

        <Reveal delay={0.2} className="mt-8 text-center">
          <p className="text-sm text-muted-foreground">All prices exclude 18% GST.</p>
        </Reveal>

        <Reveal delay={0.1} className="mx-auto mt-12 max-w-3xl">
          <div className="flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-6 sm:flex-row sm:items-start sm:gap-5 sm:p-8">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground">Pricing Information</h3>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {PRICING_NOTES.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{point}</span>
                  </li>
                ))}
                <li className="flex items-start gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  <span>
                    An additional <strong className="font-semibold text-foreground">18% GST</strong>{" "}
                    will be charged as applicable.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <SectionHeading eyebrow="Benefits" title="Business benefits" />
          </Reveal>
          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            {BENEFITS.map((benefit, index) => (
              <Reveal key={benefit.title} delay={index * 0.08}>
                <div className="h-full rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <h3 className="text-lg font-semibold text-foreground">{benefit.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {benefit.description}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-muted/40 px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <SectionHeading
              eyebrow="Add-ons"
              title="Optional add-ons"
              subtitle="Add-on availability depends on the selected plan and product limits. All prices exclude 18% GST."
            />
          </Reveal>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {ADD_ONS.map((addOn, index) => (
              <Reveal key={addOn.name} delay={index * 0.08}>
                <div className="h-full rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <h3 className="text-lg font-semibold text-foreground">{addOn.name}</h3>
                  <p className="mt-2 text-sm font-medium text-foreground">{addOn.price}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <Reveal>
            <SectionHeading
              eyebrow="FAQ"
              title="Frequently asked questions"
              subtitle="Answers below use the published plan details. Renewal, cancellation and plan-change rules are confirmed with the team."
            />
          </Reveal>
          <Reveal delay={0.1} className="mt-12">
            <Faq items={PRICING_FAQS} />
          </Reveal>
        </div>
      </section>

      <div className="pt-20">
        <section className="px-4 pb-20 sm:px-6 lg:px-8">
          <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-green-700 to-teal-800 px-6 py-16 text-center shadow-xl shadow-emerald-900/20 sm:px-16">
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.6) 0, transparent 40%), radial-gradient(circle at 80% 80%, rgba(255,255,255,0.4) 0, transparent 40%)",
              }}
            />
            <div className="relative">
              <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl">
                See Poultry Sathi in Action
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-emerald-50/90 sm:text-lg">
                Book a free demo and explore how Poultry Sathi fits your business workflow.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="w-full bg-white text-emerald-700 shadow-md hover:bg-emerald-50 sm:w-auto"
                >
                  <Link href="/contact">
                    Book Your Free Demo <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto"
                >
                  <Link href="/features">Explore Features</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

