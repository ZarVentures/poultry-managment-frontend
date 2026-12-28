"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Plus, Edit2, Trash2, X, Printer, ShoppingCart, Bird, Scale, IndianRupee, BadgeCheck, Clock, Calendar, Search, Eye } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { godownApi, retailersApi, purchasesApi, type GodownSale, type PurchaseOrderCage, type Retailer } from "@/lib/api"
import { escapeHtml, fetchOrgInfo, type OrgInfo } from "@/lib/org-info"
import { toast } from "sonner"
import { usePermissions } from "@/lib/permissions"
import { toDateOnlyString, formatDate, getTodayIST } from "@/lib/date-utils"
import { advanceFromOverpayment, derivePaymentStatus } from "@/lib/payment-status"
import { BIRD_TYPES, DEFAULT_BIRD_TYPE, birdTypeLabel, birdTypePrintBadge, birdTypeTone, normalizeBirdTypeUi } from "@/lib/bird-types"
import { BirdTypeBadge, BirdTypeOption } from "@/components/bird-type-badge"

const PAYMENT_MODES = ["cash", "upi", "card", "cheque", "bank_transfer", "advance"] as const
type PaymentMode = typeof PAYMENT_MODES[number]
interface PaymentRow { mode: PaymentMode; amount: string }
const emptyPayment = (): PaymentRow => ({ mode: "cash", amount: "" })
const saleNumber = (sale: GodownSale | any) =>
  sale?.saleNo || sale?.invoiceNumber || ""


export default function GodownSalePage() {
  const { canCreate } = usePermissions()
  const [sales, setSales] = useState<GodownSale[]>([])
  const [retailers, setRetailers] = useState<Retailer[]>([])

  const [loading, setLoading] = useState(false)
  const savingRef = useRef(false)
  const [mounted, setMounted] = useState(false)
  const [showDialog, setShowDialog] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"" | "paid" | "partial" | "pending">("")
  const [listChickenType, setListChickenType] = useState("all")
  const [dateRangeStart, setDateRangeStart] = useState<Date | undefined>(undefined)
  const [dateRangeEnd, setDateRangeEnd] = useState<Date | undefined>(undefined)
  const [allowEditBillNo, setAllowEditBillNo] = useState(false)
  const [isViewMode, setIsViewMode] = useState(false)
  const [formData, setFormData] = useState({
    saleDate: getTodayIST(),
    purchaseBillNo: "",
    invoiceNumber: "",
    retailerId: "",
    customerName: "",
    numberOfBirds: "",
    totalWeight: "",
    ratePerKg: "",
    totalAmount: "",
    paymentStatus: "pending" as "paid" | "pending" | "partial",
    notes: "",
    birdType: "",
  })
  const [payments, setPayments] = useState<PaymentRow[]>([emptyPayment()])
  const [godownCages, setGodownCages] = useState<PurchaseOrderCage[]>([])
  const [invoiceList, setInvoiceList] = useState<Array<{ id: string; orderNumber: string; supplierName: string; birdType?: string }>>([])
  const [godownStock, setGodownStock] = useState<number | null>(null)
  const [orgInfo, setOrgInfo] = useState<OrgInfo>({ name: "", location: "", phone: "" })

  useEffect(() => {
    setMounted(true)
    fetchSales()
    fetchRetailers()
    fetchGodownStock()
    fetchGodownCages()
    fetchInvoiceList()
    fetchOrgInfo().then(setOrgInfo).catch(() => {})
  }, [])
  const fetchSales = async () => {
    try {
      setLoading(true)
      const data = await godownApi.sales.getAll()
      setSales(Array.isArray(data) ? data : (data?.data || []))
    } catch (error: any) {
      console.error("Failed to fetch sales:", error)
      toast.error("Failed to load sales")
    } finally {
      setLoading(false)
    }
  }

  const fetchGodownStock = async () => {
    try {
      const summary: any = await godownApi.getSummary()
      const raw = summary?.currentStock ?? summary?.data?.currentStock
      const stock = Number(raw)
      const value = Number.isFinite(stock) ? stock : 0
      setGodownStock(value)
      return value
    } catch (error) {
      console.error("Failed to fetch godown stock:", error)
      return null
    }
  }

  const cageBirdType = (cage: PurchaseOrderCage) =>
    cage.purchaseOrder?.birdType ||
    invoiceList.find((b) => b.id === cage.purchaseOrderId)?.birdType ||
    cage.birdType ||
    DEFAULT_BIRD_TYPE

  const cageBillNo = (cage: PurchaseOrderCage) =>
    cage.purchaseOrder?.orderNumber ||
    invoiceList.find((b) => b.id === cage.purchaseOrderId)?.orderNumber ||
    ""

  const cageSupplier = (cage: PurchaseOrderCage) =>
    cage.purchaseOrder?.supplierName ||
    invoiceList.find((b) => b.id === cage.purchaseOrderId)?.supplierName ||
    ""

  const fetchInvoiceList = async () => {
    try {
      const data = await purchasesApi.getInvoiceList()
      setInvoiceList(Array.isArray(data) ? data : [])
    } catch {
      setInvoiceList([])
    }
  }

  const fetchGodownCages = async () => {
    try {
      const data = await purchasesApi.getInGodownCages()
      setGodownCages(Array.isArray(data) ? data : [])
    } catch {
      setGodownCages([])
    }
  }

  const cagesForType = (birdType?: string, billNo?: string) => {
    const type = birdType || formData.birdType
    if (!type) return []
    return godownCages.filter((c) => {
      if (cageBirdType(c) !== type) return false
      if (!billNo) return true
      return cageBillNo(c) === billNo
    })
  }

  const availableBirdsForSale = (excludeSaleId?: string | null) => {
    const typeStock = cagesForType(formData.birdType, formData.purchaseBillNo).reduce(
      (sum, c) => sum + Number(c.numberOfBirds || 0),
      0,
    )
    const stock = formData.birdType ? typeStock : Number(godownStock) || 0
    if (!excludeSaleId) return stock
    const existing = sales.find((s) => s.id === excludeSaleId)
    const sameType = !formData.birdType || (existing?.birdType || DEFAULT_BIRD_TYPE) === formData.birdType
    return stock + (sameType ? Number(existing?.numberOfBirds) || 0 : 0)
  }

  const fetchRetailers = async () => {
    try {
      const data = await retailersApi.getAll()
      if (Array.isArray(data)) {
        const activeRetailers = data.filter(r => r.status === "active")
        // Ensure uniqueness by name to prevent UI duplicates
        const uniqueRetailers = activeRetailers.filter((v, i, a) => 
          a.findIndex(t => t.name === v.name) === i
        )
        setRetailers(uniqueRetailers)
      }
    } catch (error) {
      console.error("Failed to fetch retailers:", error)
    }
  }

  const fetchNextSaleNumber = async () => {
    try {
      const data = await godownApi.sales.nextSaleNumber()
      return data?.nextSaleNumber || ""
    } catch (error) {
      console.error('Failed to fetch next sale number:', error)
    }
    return ""
  }

  const addPayment = () => setPayments(p => [...p, emptyPayment()])
  const removePayment = (i: number) => setPayments(p => p.filter((_, idx) => idx !== i))
  const updatePayment = (i: number, field: keyof PaymentRow, value: string) =>
    setPayments(p => p.map((x, idx) => idx === i ? { ...x, [field]: value } : x))

  const resetForm = async () => {
    setEditingId(null)
    setIsViewMode(false)
    const nextNumber = await fetchNextSaleNumber()
    setFormData({
      saleDate: getTodayIST(),
      purchaseBillNo: "",
      invoiceNumber: nextNumber,
      retailerId: "",
      customerName: "",
      numberOfBirds: "",
      totalWeight: "",
      ratePerKg: "",
      totalAmount: "",
      paymentStatus: "pending",
      notes: "",
      birdType: "",
    })
    setPayments([emptyPayment()])
    setEditingId(null)
    setAllowEditBillNo(false)
  }

  const openSaleDialog = async (sale: GodownSale, viewOnly: boolean) => {
    setIsViewMode(viewOnly)
    setFormData({
      saleDate: toDateOnlyString(sale.saleDate) || getTodayIST(),
      purchaseBillNo: (sale as any).purchaseBillNo || "",
      invoiceNumber: saleNumber(sale),
      retailerId: (sale as any).retailerId || "",
      customerName: sale.customerName,
      numberOfBirds: String(sale.numberOfBirds || ""),
      totalWeight: String(sale.totalWeight || ""),
      ratePerKg: String(sale.ratePerKg || ""),
      totalAmount: String(sale.totalAmount || ""),
      paymentStatus: (sale as any).paymentStatus || "pending",
      notes: sale.notes || "",
      birdType: normalizeBirdTypeUi(sale.birdType),
    })
    
    // Load payments from sale data
    const salePayments = (sale as any).payments
    if (salePayments && salePayments.length > 0) {
      setPayments(salePayments.map((p: any) => ({ 
        mode: (p.paymentMode || "cash") as PaymentMode, 
        amount: String(p.amount) 
      })))
    } else {
      setPayments([emptyPayment()])
    }
    
    setEditingId(sale.id)
    setAllowEditBillNo(false)
    await fetchGodownStock()
    setShowDialog(true)
  }

  const handleEdit = (sale: GodownSale) => openSaleDialog(sale, false)
  const handleView = (sale: GodownSale) => openSaleDialog(sale, true)



  const calculateTotal = () => {
    const weight = parseFloat(formData.totalWeight) || 0
    const rate = parseFloat(formData.ratePerKg) || 0
    return (weight * rate).toFixed(2)
  }

  const totalPaymentMade = payments.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0)
  const dueAmount = parseFloat(formData.totalAmount || calculateTotal()) || 0
  const balanceAmount = Math.max(0, dueAmount - totalPaymentMade)
  const autoPaymentStatus = derivePaymentStatus(dueAmount, totalPaymentMade)
  const advanceCredit = advanceFromOverpayment(dueAmount, totalPaymentMade)

  useEffect(() => {
    if (isViewMode) return
    if (formData.paymentStatus === autoPaymentStatus) return
    setFormData((prev) => ({ ...prev, paymentStatus: autoPaymentStatus }))
  }, [autoPaymentStatus, formData.paymentStatus, isViewMode])

  const handleOpenNewSale = async () => {
    const stock = await fetchGodownStock()
    const available = stock ?? godownStock
    if (available !== null && available <= 0) {
      toast.error("Cannot create sale. Godown has 0 birds.")
      return
    }
    setIsViewMode(false)
    await fetchGodownCages()
    await resetForm()
    setShowDialog(true)
  }

  const handleSave = async () => {
    if (savingRef.current || isViewMode) return

    const missing: string[] = []
    if (!formData.saleDate) missing.push("Sale Date")
    if (!formData.customerName.trim()) missing.push("Customer Name")
    if (!(parseInt(formData.numberOfBirds, 10) > 0)) missing.push("Number of Birds")
    if (!(parseFloat(formData.totalWeight) > 0)) missing.push("Total Weight")
    if (!(parseFloat(formData.ratePerKg) > 0)) missing.push("Rate per Kg")
    const enteredAmount = parseFloat(formData.totalAmount)
    const computedAmount = (parseFloat(formData.totalWeight) || 0) * (parseFloat(formData.ratePerKg) || 0)
    if (!(enteredAmount > 0) && !(computedAmount > 0)) missing.push("Total Amount")
    if (!formData.paymentStatus) missing.push("Payment Status")
    if (!formData.birdType) missing.push("Chicken type")
    if (missing.length > 0) {
      toast.error(`Please fill all required fields: ${missing.join(", ")}`)
      return
    }

    const requestedBirds = parseInt(formData.numberOfBirds, 10) || 0
    if (requestedBirds <= 0) {
      toast.error("Number of birds must be greater than 0")
      return
    }

    savingRef.current = true
    setLoading(true)

    try {
      const latestStock = await fetchGodownStock()
      if (latestStock !== null) {
        const existingBirds = editingId
          ? Number(sales.find((s) => s.id === editingId)?.numberOfBirds || 0)
          : 0
        const available = latestStock + existingBirds
        if (available <= 0) {
          toast.error("Cannot create sale. Godown has 0 birds.")
          return
        }
        if (requestedBirds > available) {
          toast.error(`Cannot sell ${requestedBirds} birds. Only ${available} birds available in godown.`)
          return
        }
      }

      const validPayments = payments.filter(p => parseFloat(p.amount) > 0).map(p => ({ 
        paymentMode: p.mode, 
        amount: p.amount 
      }))
      
      let cagePayload: Array<{ cageId: string; soldBirds: number; soldWeight: number }> = []
      if (formData.purchaseBillNo) {
        try {
          const matchedCages = await purchasesApi.getCagesByOrderNumber(formData.purchaseBillNo, 'in_godown')
          cagePayload = matchedCages
            .filter((c: any) => c?.id)
            .map((c: any) => ({
              cageId: c.id,
              soldBirds: Number(c.numberOfBirds || 0),
              soldWeight: Number(c.godownInwardWeight ?? c.purchaseWeight ?? 0),
            }))
        } catch (error) {
          console.warn('Could not resolve in-godown cages for purchase bill:', error)
        }
      }

      const saleData = {
        retailerId: formData.retailerId || undefined,
        saleDate: formData.saleDate,
        invoiceNumber: formData.invoiceNumber || undefined,
        saleNo: formData.invoiceNumber || undefined,
        customerName: formData.customerName,
        numberOfBirds: parseInt(formData.numberOfBirds) || 0,
        totalWeight: parseFloat(formData.totalWeight) || undefined,
        ratePerKg: parseFloat(formData.ratePerKg) || undefined,
        totalAmount: parseFloat(formData.totalAmount) || parseFloat(calculateTotal()) || 0,
        paymentStatus: autoPaymentStatus,
        amountReceived: totalPaymentMade,
        notes: formData.notes,
        birdType: formData.birdType || DEFAULT_BIRD_TYPE,
        purchaseBillNo: formData.purchaseBillNo || undefined,
        payments: validPayments,
        cages: cagePayload,
        cageIds: cagePayload.map((c) => c.cageId),
      }

      if (editingId) {
        await godownApi.sales.update(editingId, saleData)
        toast.success("Sale updated successfully")
      } else {
        const saved = await godownApi.sales.create(saleData)
        const savedNo = saleNumber(saved)
        if (savedNo) {
          toast.success(`Sale created successfully - GDS No: ${savedNo}`)
        } else {
          toast.success("Sale created successfully")
        }
      }

      await fetchSales()
      await fetchGodownStock()
      await fetchGodownCages()
      resetForm()
      setShowDialog(false)
    } catch (error: any) {
      console.error("Failed to save sale:", error)
      toast.error(error.message || "Failed to save sale")
    } finally {
      savingRef.current = false
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this sale?")) return

    try {
      setLoading(true)
      await godownApi.sales.delete(id)
      toast.success("Sale deleted successfully")
      await fetchSales()
      await fetchGodownStock()
    } catch (error: any) {
      console.error("Failed to delete sale:", error)
      toast.error("Failed to delete sale")
    } finally {
      setLoading(false)
    }
  }

  const handleRetailerChange = (retailerId: string) => {
    const retailer = retailers.find(r => r.id === retailerId)
    if (retailer) {
      setFormData({
        ...formData,
        retailerId,
        customerName: retailer.name,
      })
    } else {
      setFormData({ ...formData, retailerId: '', customerName: '' })
    }
  }

  const handleDateRangeChange = (start: Date | undefined, end: Date | undefined) => {
    setDateRangeStart(start)
    setDateRangeEnd(end)
  }

  const filteredSales = useMemo(() => {
    let filtered = [...sales]

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim()
      filtered = filtered.filter(
        (sale) =>
          sale.customerName.toLowerCase().includes(query) ||
          saleNumber(sale).toLowerCase().includes(query)
      )
    }

    if (listChickenType !== "all") {
      filtered = filtered.filter((sale) => (sale.birdType || DEFAULT_BIRD_TYPE) === listChickenType)
    }

    if (statusFilter) {
      filtered = filtered.filter(
        (sale) => ((sale as any).paymentStatus || "pending") === statusFilter,
      )
    }

    // Apply date range filter
    if (dateRangeStart && dateRangeEnd) {
      const start = new Date(dateRangeStart)
      const end = new Date(dateRangeEnd)
      start.setHours(0, 0, 0, 0)
      end.setHours(23, 59, 59, 999)

      filtered = filtered.filter((sale) => {
        const saleDate = new Date(sale.saleDate)
        saleDate.setHours(0, 0, 0, 0)
        return saleDate >= start && saleDate <= end
      })
    }

    return filtered
  }, [sales, searchQuery, listChickenType, statusFilter, dateRangeStart, dateRangeEnd])

  const billsForType = useMemo(() => {
    const map = new Map<string, { orderNumber: string; supplierName: string }>()
    for (const cage of cagesForType(formData.birdType)) {
      const orderNumber = cageBillNo(cage)
      if (!orderNumber || map.has(orderNumber)) continue
      map.set(orderNumber, {
        orderNumber,
        supplierName: cageSupplier(cage),
      })
    }
    return Array.from(map.values())
  }, [godownCages, invoiceList, formData.birdType])

  const salesStats = useMemo(() => {
    return filteredSales.reduce(
      (acc, sale) => {
        const birds = Number(sale.numberOfBirds || 0)
        const weight = Number(sale.totalWeight || 0)
        const totalAmount = Number(sale.totalAmount || 0)
        const amountReceived = Number((sale as any).amountReceived || 0)
        const pending = Math.max(0, totalAmount - amountReceived)

        acc.totalBirds += birds
        acc.totalWeight += weight
        acc.totalAmount += totalAmount
        acc.totalPaid += amountReceived
        acc.totalPending += pending
        return acc
      },
      { totalBirds: 0, totalWeight: 0, totalAmount: 0, totalPaid: 0, totalPending: 0 },
    )
  }, [filteredSales])

  const handlePrintReport = () => {
    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Godown Sales Report</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            h1 { text-align: center; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; font-weight: bold; }
            .header { margin-bottom: 20px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Godown Sales Report</h1>
            <div><strong>Generated:</strong> ${new Date().toLocaleString()}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>GDS No</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Quantity</th>
                <th>Weight</th>
                <th>Rate</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${filteredSales.map(sale => `
                <tr>
                  <td>${escapeHtml(saleNumber(sale) || "-")}</td>
                  <td>${new Date(sale.saleDate).toLocaleDateString('en-GB')}</td>
                  <td>${sale.customerName}</td>
                  <td>${sale.numberOfBirds} birds</td>
                  <td>${Number(sale.totalWeight || 0).toFixed(2)} kg</td>
                  <td>₹${Number(sale.ratePerKg || 0).toFixed(2)}/kg</td>
                  <td>₹${Number(sale.totalAmount || 0).toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </body>
      </html>
    `

    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.setAttribute('aria-hidden', 'true')
    document.body.appendChild(iframe)

    const cleanup = () => {
      window.setTimeout(() => iframe.remove(), 100)
    }

    iframe.onload = () => {
      const win = iframe.contentWindow
      if (!win) return cleanup()
      win.focus()
      win.addEventListener('afterprint', cleanup)
      try {
        win.print()
      } catch {
        cleanup()
      }
    }

    const iframeDoc = iframe.contentDocument
    if (iframeDoc) {
      iframeDoc.open()
      iframeDoc.write(printContent)
      iframeDoc.close()
    }
    window.setTimeout(cleanup, 30000)
  }

  const handlePrintSale = async (sale: GodownSale) => {
    const org = await fetchOrgInfo()
    const received = Number((sale as any).amountReceived || 0)
    const totalAmount = Number(sale.totalAmount || 0)
    const balance = Math.max(0, totalAmount - received)
    const payments = Array.isArray((sale as any).payments) ? (sale as any).payments : []
    const subtotal = totalAmount
    const discount = 0
    const tax = 0
    const grandTotal = subtotal - discount + tax
    const invoiceNumber = saleNumber(sale) || "-"
    const invoiceDate = new Date(sale.saleDate).toLocaleDateString('en-GB')
    const dueDate = new Date(sale.saleDate)
    dueDate.setDate(dueDate.getDate() + 7)
    const dueDateLabel = dueDate.toLocaleDateString('en-GB')
    const paymentStatus = ((sale as any).paymentStatus || "pending").toUpperCase()
    const matchedRetailer = 
      retailers.find((r) => String(r.id) === String((sale as any).retailerId || "")) ||
      retailers.find((r) => r.name.toLowerCase() === String(sale.customerName || "").toLowerCase().trim()) ||
      (sale as any).retailer || null
    const customerPhone = String(
      (sale as any).customerPhone ||
      (sale as any).phone ||
      matchedRetailer?.phone ||
      ""
    ).trim()
    const customerAddress = String(
      (sale as any).customerAddress ||
      (sale as any).address ||
      matchedRetailer?.address ||
      ""
    ).trim()
    const barcodeBars = Array.from({ length: 36 }, (_, i) => `<span style="height:${10 + (i % 5) * 3}px"></span>`).join("")
    const qrPattern = Array.from({ length: 64 }, (_, i) => `<span class="qr-cell ${i % 7 === 0 || i % 11 === 3 || i % 13 === 2 ? "active" : ""}"></span>`).join("")

    const invoiceRows = (() => {
      try {
        const parsed = JSON.parse(sale.notes || "")
        if (parsed?.customerRows?.length) {
          return parsed.customerRows.map((row: any) => ({
            psc: row.numBirds || 0,
            wt: Number(row.weight || 0),
            rate: Number(row.rate || Number(sale.ratePerKg || 0)),
            amt: Number(row.amount || 0),
            paid: Number(row.amount || 0),
          }))
        }
      } catch {}
      return [{
        psc: Number(sale.numberOfBirds || 0),
        wt: Number(sale.totalWeight || 0),
        rate: Number(sale.ratePerKg || 0),
        amt: Number(subtotal),
        paid: Number(received),
      }]
    })()

    const invoiceHtml = `
      <div class="invoice-shell">
        <div class="form-header">
          <div class="form-title">${escapeHtml(org.name || "Business")}</div>
          <div class="form-meta">
            <div class="meta-row"><span>Bill No.</span><strong>${invoiceNumber}</strong></div>
            <div class="meta-row"><span>Date</span><strong>${invoiceDate}</strong></div>
            <div class="meta-row"><span>Chicken type</span><strong>${birdTypePrintBadge(sale.birdType)}</strong></div>
          </div>
        </div>

        <div class="customer-line">
          <div class="customer-label">Name</div>
          <div class="customer-value">${sale.customerName || matchedRetailer?.name || 'Customer Name'}</div>
        </div>

        <table class="invoice-table">
          <thead>
            <tr>
              <th>Sr.</th>
              <th>Psc.</th>
              <th>Wt.</th>
              <th>Rate</th>
              <th>Amt</th>
            </tr>
          </thead>
          <tbody>
            ${invoiceRows.map((row: any, index: number) => `
              <tr>
                <td>${index + 1}</td>
                <td>${row.psc}</td>
                <td>${row.wt.toFixed(3)}</td>
                <td>₹${row.rate.toFixed(0)}</td>
                <td>₹${row.amt.toFixed(0)}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr class="totals-row">
              <td><strong>Total</strong></td>
              <td><strong>${invoiceRows.reduce((sum: number, row: any) => sum + (row.psc || 0), 0)}</strong></td>
              <td><strong>${invoiceRows.reduce((sum: number, row: any) => sum + (row.wt || 0), 0).toFixed(3)}</strong></td>
              <td></td>
              <td><strong>₹${invoiceRows.reduce((sum: number, row: any) => sum + (row.amt || 0), 0).toFixed(0)}</strong></td>
            </tr>
          </tfoot>
        </table>

        <div style="display:flex; justify-content:flex-end; margin-top:8px;">
          <div class="total-summary-block" style="width:240px; border:1px solid #111; border-radius:6px; padding:8px; background:#fff;">
            <div style="display:flex; justify-content:space-between; padding:6px 0;"><div class="total-summary-label">Amount</div><div class="total-summary-value">₹${invoiceRows.reduce((sum: number, row: any) => sum + (row.amt || 0), 0).toFixed(0)}</div></div>
            <div style="display:flex; justify-content:space-between; padding:6px 0;"><div class="total-summary-label">Paid</div><div class="total-summary-value">₹${invoiceRows.reduce((sum: number, row: any) => sum + (row.paid || 0), 0).toFixed(0)}</div></div>
            <div style="display:flex; justify-content:space-between; padding:6px 0; border-top:1px solid #111; margin-top:4px;"><div class="total-summary-label">Balance</div><div class="total-summary-value">₹${Math.max(0, invoiceRows.reduce((sum: number, row: any) => sum + (row.amt || 0), 0) - invoiceRows.reduce((sum: number, row: any) => sum + (row.paid || 0), 0)).toFixed(0)}</div></div>
          </div>
        </div>

        <div class="bottom-info">
          <div class="signature-block">
            <div class="signature-line"></div>
            <div class="label">Authorized Signature</div>
          </div>
        </div>
      </div>
    `

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Invoice - ${sale.invoiceNumber || "Godown Sale"}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 0; padding: 0; color: #111; background: #fff; }
            @page { size: A4 portrait; margin: 10mm; }
            .page { width: 100%; max-width: 210mm; margin: 0 auto; padding: 0; }
            .invoice-shell { position: relative; background: #fff; border: 1px solid #111; border-radius: 8px; padding: 16px; }
            .form-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; border: 1px solid #111; padding: 10px; margin-bottom: 10px; }
            .form-title { font-size: 24px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
            .form-meta { text-align: right; min-width: 190px; }
            .meta-row { display: flex; justify-content: space-between; gap: 6px; font-size: 12px; color: #111; margin-top: 6px; }
            .meta-row span { font-weight: 700; }
            .customer-line { display: flex; align-items: center; gap: 10px; border: 1px solid #111; padding: 10px; margin-bottom: 10px; }
            .customer-label { min-width: 60px; font-size: 13px; font-weight: 700; }
            .customer-value { flex: 1; border-bottom: 1px solid #111; padding-bottom: 4px; font-size: 13px; font-weight: 600; }
            .invoice-table { width: 100%; border-collapse: collapse; border: 1px solid #111; }
            .invoice-table th, .invoice-table td { border: 1px solid #111; padding: 8px 10px; text-align: center; font-size: 12px; }
            .invoice-table th { font-weight: 700; }
            .totals-row td { border-top: 2px solid #111; font-weight: 700; }
            .bottom-info { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-top: 12px; padding: 0 2px; }
            .signature-block { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; margin-top: 10px; }
            .signature-line { width: 160px; height: 1px; background: #111; }
            @media print { body { background: #fff; } .page { padding: 0; } .invoice-shell { box-shadow: none; border: 1px solid #111; } }
          </style>
        </head>
        <body>
          <div class="page">
            <div class="invoice-shell">
              ${invoiceHtml}
            </div>
          </div>
        </body>
      </html>
    `

    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.setAttribute('aria-hidden', 'true')
    document.body.appendChild(iframe)

    const cleanup = () => {
      window.setTimeout(() => iframe.remove(), 100)
    }

    iframe.onload = () => {
      const win = iframe.contentWindow
      if (!win) return cleanup()
      win.focus()
      win.addEventListener('afterprint', cleanup)
      try {
        win.print()
      } catch {
        cleanup()
      }
    }

    const iframeDoc = iframe.contentDocument
    if (iframeDoc) {
      iframeDoc.open()
      iframeDoc.write(printContent)
      iframeDoc.close()
    }
    window.setTimeout(cleanup, 30000)
  }

  const fieldsLocked = loading || isViewMode

  if (!mounted) return null

  return (
    <DashboardLayout>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Godown Sales</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">Record sales from godown</p>
            </div>
          </div>
          <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) setIsViewMode(false) }}>
            {canCreate("godown") && (
            <Button onClick={handleOpenNewSale} className="shrink-0 self-start sm:self-auto">
              <Plus className="mr-0" size={20} />
              New Sale
            </Button>
            )}
            <DialogContent className="max-sm:max-w-[calc(100%-2rem)] sm:max-w-xl lg:max-w-2xl max-h-[90vh] flex flex-col rounded-2xl" aria-describedby="dialog-description">
              <DialogHeader className="pb-1">
                <DialogTitle className="text-xl">{isViewMode ? "View Sale" : editingId ? "Edit Sale" : "New Sale"}</DialogTitle>
                <p id="dialog-description" className="sr-only">
                  {isViewMode ? "View godown sale details" : editingId ? "Edit godown sale details" : "Create a new godown sale"}
                </p>
              </DialogHeader>
              <div className="flex-1 space-y-5 overflow-y-auto pr-1 pb-2">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Sale Date *</Label>
                    <DatePicker
                      value={formData.saleDate}
                      onChange={(date) => setFormData({ ...formData, saleDate: date })}
                      disabled={fieldsLocked}
                      todayOnly
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Godown Sale No</Label>
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowEditBillNo}
                          onChange={(e) => setAllowEditBillNo(e.target.checked)}
                          className="cursor-pointer"
                          disabled={isViewMode}
                        />
                        <span>Edit manually</span>
                      </label>
                    </div>
                    <Input
                      value={formData.invoiceNumber}
                      onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                      placeholder="Auto-generated on save"
                      disabled={fieldsLocked}
                      readOnly={!allowEditBillNo || isViewMode}
                      className={!allowEditBillNo || isViewMode ? "bg-gray-50" : ""}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Chicken type *</Label>
                  <Select
                    value={formData.birdType || "__none__"}
                    onValueChange={(v) => {
                      const next = v === "__none__" ? "" : v
                      setFormData((f) => ({
                        ...f,
                        birdType: next,
                        purchaseBillNo:
                          next && f.purchaseBillNo && cagesForType(next, f.purchaseBillNo).length === 0
                            ? ""
                            : f.purchaseBillNo,
                      }))
                    }}
                    disabled={fieldsLocked}
                  >
                    <SelectTrigger className={`w-full ${formData.birdType ? birdTypeTone(formData.birdType).trigger : ""}`}>
                      <SelectValue placeholder="Select chicken type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Select chicken type...</SelectItem>
                      {BIRD_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value} className={birdTypeTone(t.value).text}>
                          <BirdTypeOption value={t.value} />
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Purchase Bill No</Label>
                  <Select
                    value={formData.purchaseBillNo || "__none__"}
                    onValueChange={(v) => setFormData((f) => ({ ...f, purchaseBillNo: v === "__none__" ? "" : v }))}
                    disabled={fieldsLocked || !formData.birdType}
                  >
                    <SelectTrigger className={`w-full ${formData.birdType ? birdTypeTone(formData.birdType).trigger : ""}`}>
                      <SelectValue placeholder={formData.birdType ? "All godown stock of this type" : "Select chicken type first"} />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      <SelectItem value="__none__">All godown stock of this type</SelectItem>
                      {billsForType.map((b) => (
                        <SelectItem key={b.orderNumber} value={b.orderNumber}>
                          {b.orderNumber}{b.supplierName ? ` — ${b.supplierName}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Retailer (Optional)</Label>
                  <Select
                    value={formData.retailerId || '__none__'}
                    onValueChange={(v) => handleRetailerChange(v === '__none__' ? '' : v)}
                    disabled={fieldsLocked}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select retailer" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      <SelectItem value="__none__">Select retailer...</SelectItem>
                      {retailers.map((retailer) => (
                        <SelectItem key={retailer.id} value={retailer.id}>
                          {retailer.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input value={retailers.find(r => r.id === formData.retailerId)?.phone || ""} disabled className="bg-gray-50" />
                  </div>
                  <div className="space-y-2">
                    <Label>Address</Label>
                    <Input value={retailers.find(r => r.id === formData.retailerId)?.address || ""} disabled className="bg-gray-50" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Customer Name *</Label>
                  <Input
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    placeholder="Customer name"
                    disabled={fieldsLocked}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Number of Birds *</Label>
                    <Input
                      type="number"
                      min={1}
                      max={availableBirdsForSale(editingId)}
                      value={formData.numberOfBirds}
                      onChange={(e) => setFormData({ ...formData, numberOfBirds: e.target.value })}
                      placeholder="0"
                      disabled={fieldsLocked}
                      onWheel={(e) => e.currentTarget.blur()}
                    />
                    <p className="text-xs text-muted-foreground">
                      Available in godown{formData.birdType ? ` (${birdTypeLabel(formData.birdType)})` : ""}: {availableBirdsForSale(editingId)} birds
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Rate per Kg (₹) *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.ratePerKg}
                      onChange={(e) => {
                        const rate = e.target.value
                        const total = (parseFloat(formData.totalWeight || "0") * parseFloat(rate || "0")).toFixed(2)
                        setFormData({ ...formData, ratePerKg: rate, totalAmount: total })
                      }}
                      placeholder="0.00"
                      disabled={fieldsLocked}
                      onWheel={(e) => e.currentTarget.blur()} 
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label>Total Weight (kg) *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.totalWeight}
                      onChange={(e) => {
                        const weight = e.target.value
                        const total = (parseFloat(weight || "0") * parseFloat(formData.ratePerKg || "0")).toFixed(2)
                        setFormData({ ...formData, totalWeight: weight, totalAmount: total })
                      }}
                      placeholder="0.00"
                      disabled={fieldsLocked}
                      onWheel={(e) => e.currentTarget.blur()} 
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Total Amount (₹) *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.totalAmount}
                      onChange={(e) => setFormData({ ...formData, totalAmount: e.target.value })}
                      placeholder="0.00"
                      disabled={fieldsLocked}
                      onWheel={(e) => e.currentTarget.blur()} 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Payment Status *</Label>
                    <Select value={autoPaymentStatus} disabled>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="partial">Partial</SelectItem>
                        <SelectItem value="paid">Paid</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-muted-foreground">
                      Auto: exact = Paid, less = Partial, none = Pending. Extra becomes advance.
                    </p>
                  </div>
                </div>

                {/* Payment Breakdown Card */}
                <Card className="rounded-2xl border-purple-200">
                  <CardHeader className="border-b border-purple-100 bg-purple-50 px-5 py-3">
                    <CardTitle className="text-sm text-purple-900">Payment Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-4">
                    <div className="space-y-3">
                      <div className="hidden gap-4 sm:grid sm:grid-cols-2">
                        <Label className="text-sm font-medium">Payment Mode</Label>
                        <Label className="text-sm font-medium">Amount (₹)</Label>
                      </div>
                      {payments.map((p, i) => (
                        <div key={i} className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                          <Select value={p.mode} onValueChange={v => updatePayment(i, "mode", v as PaymentMode)} disabled={fieldsLocked}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="advance">Advance</SelectItem>
                              <SelectItem value="cash">Cash</SelectItem>
                              <SelectItem value="upi">UPI</SelectItem>
                              <SelectItem value="card">Card</SelectItem>
                              <SelectItem value="cheque">Cheque</SelectItem>
                              <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                            </SelectContent>
                          </Select>
                          <div className="flex gap-1">
                            <Input 
                              type="number" 
                              step="0.01" 
                              placeholder="0.00" 
                              value={p.amount} 
                              onChange={e => updatePayment(i, "amount", e.target.value)} 
                              disabled={fieldsLocked}  
                              onWheel={(e) => e.currentTarget.blur()}
                            />
                            {payments.length > 1 && !isViewMode && (
                              <Button 
                                type="button" 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => removePayment(i)} 
                                className="shrink-0 px-2 text-red-500"
                              >
                                <X size={14} />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                      {!isViewMode && (
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={addPayment} 
                        disabled={loading}
                      >
                        <Plus size={14} className="mr-1" /> Add Payment Mode
                      </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-4 border-t pt-2 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Total Received (₹)</Label>
                        <Input 
                          value={`₹${totalPaymentMade.toFixed(2)}`} 
                          disabled 
                          className="bg-gray-50 font-semibold text-green-700" 
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Balance (₹)</Label>
                        <Input 
                          value={`₹${balanceAmount.toFixed(2)}`} 
                          disabled 
                          className="bg-gray-50 font-semibold text-red-600" 
                        />
                      </div>
                    </div>
                    {advanceCredit > 0.001 && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                        Extra ₹{advanceCredit.toFixed(2)} will be added to this customer&apos;s advance balance.
                      </div>
                    )}
                  </CardContent>
                </Card>

                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Additional notes"
                    rows={3}
                    disabled={fieldsLocked}
                    onWheel={(e) => e.currentTarget.blur()} 
                  />
                </div>

                <div className="flex gap-2">
                  {isViewMode ? (
                    <Button type="button" onClick={() => setShowDialog(false)} className="flex-1">
                      Close
                    </Button>
                  ) : (
                    <>
                      <Button
                        type="button"
                        onClick={handleSave}
                        className="flex-1"
                        disabled={loading || availableBirdsForSale(editingId) <= 0}
                      >
                        {loading ? "Saving..." : editingId ? "Update" : "Create"}
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => setShowDialog(false)} disabled={loading} aria-label="Cancel">
                        <X size={20} />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 [&>*]:break-words">
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">Total Birds</p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <Bird size={17} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">{salesStats.totalBirds.toLocaleString("en-IN")}</div>
            <p className="mt-auto pt-4 text-xs text-muted-foreground">Birds sold</p>
          </div>
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">Total Weight</p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <Scale size={17} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">{salesStats.totalWeight.toFixed(2)} kg</div>
            <p className="mt-auto pt-4 text-xs text-muted-foreground">Weight sold</p>
          </div>
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">Total Amount</p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <IndianRupee size={17} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight">₹{salesStats.totalAmount.toFixed(2)}</div>
            <p className="mt-auto pt-4 text-xs text-muted-foreground">Total sale value</p>
          </div>
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">Total Paid</p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <BadgeCheck size={17} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight text-green-700">₹{salesStats.totalPaid.toFixed(2)}</div>
            <p className="mt-auto pt-4 text-xs text-muted-foreground">Amount received</p>
          </div>
          <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">Total Pending</p>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                <Clock size={17} />
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold tracking-tight text-red-600">₹{salesStats.totalPending.toFixed(2)}</div>
            <p className="mt-auto pt-4 text-xs text-muted-foreground">Balance pending</p>
          </div>
        </div>

        <Card className="rounded-2xl p-4 print:hidden">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div className="md:w-[320px]">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input
                  placeholder="Search by customer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-full pl-9 sm:w-[280px] md:w-[320px]"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 mb-1">
                <Calendar size={12} /> From
              </label>
              <Input type="date" className="w-full sm:w-[160px] h-10 rounded-full" value={dateRangeStart ? `${dateRangeStart.getFullYear()}-${String(dateRangeStart.getMonth() + 1).padStart(2, "0")}-${String(dateRangeStart.getDate()).padStart(2, "0")}` : ""} onChange={(e) => { const v = e.target.value; if (v) { const [y, m, d] = v.split("-").map(Number); setDateRangeStart(new Date(y, m - 1, d)) } else { setDateRangeStart(undefined) } }} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 mb-1">
                <Calendar size={12} /> To
              </label>
              <Input type="date" className="w-full sm:w-[160px] h-10 rounded-full" value={dateRangeEnd ? `${dateRangeEnd.getFullYear()}-${String(dateRangeEnd.getMonth() + 1).padStart(2, "0")}-${String(dateRangeEnd.getDate()).padStart(2, "0")}` : ""} onChange={(e) => { const v = e.target.value; if (v) { const [y, m, d] = v.split("-").map(Number); setDateRangeEnd(new Date(y, m - 1, d)) } else { setDateRangeEnd(undefined) } }} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Chicken type</label>
              <Select value={listChickenType} onValueChange={setListChickenType}>
                <SelectTrigger className="h-10 w-full sm:w-[200px] rounded-full">
                  <SelectValue placeholder="All chicken types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All chicken types</SelectItem>
                  {BIRD_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Status</label>
              <Select value={statusFilter || "__all__"} onValueChange={(v) => setStatusFilter(v === "__all__" ? "" : v as "paid" | "partial" | "pending")}>
                <SelectTrigger className="h-10 w-full sm:w-[140px] rounded-full">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All Status</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-10 rounded-full px-5"
              onClick={handlePrintReport}
            >
              <Printer className="mr-2" size={16} />
              Print Report
            </Button>
          </div>
        </Card>

        <Card>
          <CardContent>
            {loading && sales.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">Loading...</p>
            ) : filteredSales.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">
                {searchQuery || statusFilter || (dateRangeStart && dateRangeEnd) 
                  ? "No sales match your filters" 
                  : "No sales found"}
              </p>
            ) : (
              <Table className="min-w-[960px] [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-3">
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">GDS No</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Date</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Customer</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Type</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Birds</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Weight</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rate</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Received</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Balance</TableHead>
                    <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status</TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSales.map((sale) => {
                    const totalAmount = Number(sale.totalAmount || 0)
                    const amountReceived = Number((sale as any).amountReceived || 0)
                    const balance = Math.max(0, totalAmount - amountReceived)
                    
                    return (
                      <TableRow key={sale.id}>
                        <TableCell>{saleNumber(sale) || "-"}</TableCell>
                        <TableCell>{formatDate(sale.saleDate)}</TableCell>
                        <TableCell>{sale.customerName}</TableCell>
                        <TableCell><BirdTypeBadge value={sale.birdType} /></TableCell>
                        <TableCell className="text-right">{sale.numberOfBirds} birds</TableCell>
                        <TableCell className="text-right">{Number(sale.totalWeight || 0).toFixed(2)} kg</TableCell>
                        <TableCell className="text-right">₹{Number(sale.ratePerKg || 0).toFixed(2)}/kg</TableCell>
                        <TableCell className="text-right">₹{totalAmount.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-medium text-green-700">₹{amountReceived.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-medium text-red-600">₹{balance.toFixed(2)}</TableCell>
                        <TableCell>
                          <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                            (sale as any).paymentStatus === 'paid' ? 'bg-green-100 text-green-800' :
                            (sale as any).paymentStatus === 'partial' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {(sale as any).paymentStatus || 'pending'}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1.5">
                            <Button variant="ghost" size="icon" onClick={() => handleView(sale)} aria-label="View sale">
                              <Eye size={16} />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleEdit(sale)} aria-label="Edit sale">
                              <Edit2 size={16} />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handlePrintSale(sale)}>
                              <Printer size={16} />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(sale.id)}>
                              <Trash2 size={16} />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  )
}
