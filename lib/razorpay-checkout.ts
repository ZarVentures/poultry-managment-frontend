export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false)
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true)
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export async function openRazorpayCheckout(options: {
  key: string
  amount: number
  currency: string
  name?: string
  description?: string
  order_id?: string
  subscription_id?: string
  prefill?: { name?: string; email?: string; contact?: string }
}): Promise<Record<string, string>> {
  const ready = await loadRazorpayScript()
  if (!ready) throw new Error('Unable to load Razorpay Checkout.')
  const Razorpay = (window as unknown as { Razorpay: new (opts: unknown) => { open: () => void } }).Razorpay
  return new Promise((resolve, reject) => {
    const checkout = new Razorpay({
      ...options,
      handler: (response: Record<string, string>) => resolve(response),
      modal: { ondismiss: () => reject(new Error('Payment was cancelled.')) },
    })
    checkout.open()
  })
}
