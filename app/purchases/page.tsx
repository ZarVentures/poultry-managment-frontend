"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Plus, Edit2, Trash2, Download, Printer, Eye, Paperclip, X, ChevronLeft, ChevronRight, ShoppingCart, Bird, IndianRupee, Wallet, Calendar, Search } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { purchasesApi, farmersApi, vehiclesApi, type PurchaseOrder as ApiPurchaseOrder, type Farmer } from "@/lib/api"
import { escapeHtml, fetchOrgInfo, orgInitials, type OrgInfo } from "@/lib/org-info"
import { usePermissions } from "@/lib/permissions"
import { toast } from "sonner"
import { getApiBaseUrl } from "@/lib/api-base-url"
import { getTodayIST, toLocalYMD, formatDate } from "@/lib/date-utils"
import { advanceFromOverpayment, derivePaymentStatus } from "@/lib/payment-status"
import { BIRD_TYPES, DEFAULT_BIRD_TYPE, birdTypeLabel, birdTypePrintBadge, birdTypeTone, normalizeBirdTypeUi } from "@/lib/bird-types"
import { BirdTypeBadge, BirdTypeOption } from "@/components/bird-type-badge"

const PAYMENT_MODES = ["cash", "upi", "card", "cheque", "bank_transfer"] as const
type PaymentMode = typeof PAYMENT_MODES[number]

interface PaymentRow { mode: PaymentMode; amount: string; isAdvance: boolean }
const emptyPayment = (): PaymentRow => ({ mode: "cash", amount: "", isAdvance: false })
const emptyCage = () => ({ cageId: "", numberOfBirds: "", cageWeight: "" })

function attachmentHref(path?: string | null) {
  if (!path) return ""
  if (/^https?:\/\//i.test(path)) return path
  const origin = getApiBaseUrl().replace(/\/$/, "").replace(/\/api\/v1$/i, "").replace(/\/api$/i, "")
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`
}

function cageStatusMeta(status?: string | null) {
  switch (status) {
    case "sold":
      return { label: "Sold", className: "bg-green-100 text-green-800" }
    case "godown_sold":
      return { label: "Godown Sold", className: "bg-emerald-100 text-emerald-800" }
    case "in_godown":
      return { label: "In Godown", className: "bg-blue-100 text-blue-800" }
    case "on_vehicle":
      return { label: "On Vehicle", className: "bg-amber-100 text-amber-800" }
    default:
      return { label: "Pending", className: "bg-gray-100 text-gray-700" }
  }
}

function paymentStatusClass(status?: string | null) {
  if (status === "paid") return "bg-green-100 text-green-800"
  if (status === "partial") return "bg-yellow-100 text-yellow-800"
  return "bg-red-100 text-red-800"
}

export default function PurchasesPage() {
  const router = useRouter()
  const { canCreate, canUpdate, canDelete } = usePermissions()
  const [purchases, setPurchases] = useState<ApiPurchaseOrder[]>([])
  const [invoiceList, setInvoiceList] = useState<Array<{ id: string; orderNumber: string; orderDate: string; supplierName: string }>>([])
  const [farmers, setFarmers] = useState<Farmer[]>([])
  const [vehicles, setVehicles] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [showDialog, setShowDialog] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(10)
  const [totalRecords, setTotalRecords] = useState(0)
  const [summaryTotals, setSummaryTotals] = useState({ totalWeight: 0, totalAmount: 0, totalPaid: 0, totalBalance: 0, count: 0 })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [dateRangeStart, setDateRangeStart] = useState<Date | undefined>()
  const [filterPaymentStatus, setFilterPaymentStatus] = useState("")
  const [dateRangeEnd, setDateRangeEnd] = useState<Date | undefined>()
  const [viewingPurchase, setViewingPurchase] = useState<ApiPurchaseOrder | null>(null)
  const [showInvoiceModal, setShowInvoiceModal] = useState(false)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null)
  const [existingAttachment, setExistingAttachment] = useState<string | null>(null)
  const [uploadingFile, setUploadingFile] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const formSession = useRef(0)
  const [allowEditBillNo, setAllowEditBillNo] = useState(false)

  const [formData, setFormData] = useState({
    orderNumber: "",
    supplierName: "",
    orderDate: getTodayIST(),
    dueDate: "",
    status: "pending" as "pending" | "received" | "cancelled",
    branch: "",
    farmerId: "",
    farmerMobile: "",
    farmLocation: "",
    vehicleId: "",
    birdType: DEFAULT_BIRD_TYPE,
    purchaseMode: "cage" as "cage" | "bulk",
    totalWeight: "",
    totalBirds: "",
    purchasePaymentStatus: "pending" as "paid" | "pending" | "partial",
    ratePerKg: "",
    transportCharges: "",
    otherCharges: "",
    notes: "",
  })
  const [cages, setCages] = useState([emptyCage()])
  const [payments, setPayments] = useState<PaymentRow[]>([emptyPayment()])
  const [orgInfo, setOrgInfo] = useState<OrgInfo>({ name: "", location: "", phone: "" })

  useEffect(() => {
    setMounted(true)
    fetchInvoiceList()
    fetchFarmers()
    fetchVehicles()
    fetchOrgInfo().then(setOrgInfo).catch(() => {})
  }, [])

  useEffect(() => {
    fetchPurchases()
  }, [currentPage, pageSize, searchQuery, dateRangeStart, dateRangeEnd, filterPaymentStatus])

  const fetchPurchases = async () => {
    try {
      setLoading(true)
      const data = await purchasesApi.getAll({
        page: currentPage,
        limit: pageSize,
        supplier: searchQuery || undefined,
        startDate: toLocalYMD(dateRangeStart),
        endDate: toLocalYMD(dateRangeEnd),
        status: filterPaymentStatus || undefined,
      })

      if (data && typeof data === "object" && "data" in data) {
        setPurchases(Array.isArray(data.data) ? data.data : [])
        setTotalRecords(Number(data.total || 0))
        setSummaryTotals(data.summary || { totalWeight: 0, totalAmount: 0, totalPaid: 0, totalBalance: 0, count: 0 })
      } else {
        setPurchases(Array.isArray(data) ? data : [])
        setTotalRecords(Array.isArray(data) ? data.length : 0)
        setSummaryTotals({ totalWeight: 0, totalAmount: 0, totalPaid: 0, totalBalance: 0, count: Array.isArray(data) ? data.length : 0 })
      }
    } catch { toast.error("Failed to load purchases") }
    finally { setLoading(false) }
  }

  const fetchInvoiceList = async () => {
    try { setInvoiceList(Array.isArray(await purchasesApi.getInvoiceList()) ? await purchasesApi.getInvoiceList() : []) }
    catch { setInvoiceList([]) }
  }

  const fetchFarmers = async () => {
    try { setFarmers(Array.isArray(await farmersApi.getActive()) ? await farmersApi.getActive() as Farmer[] : []) }
    catch { setFarmers([]) }
  }

  const fetchVehicles = async () => {
    try { setVehicles(Array.isArray(await vehiclesApi.getAll()) ? await vehiclesApi.getAll() : []) }
    catch { setVehicles([]) }
  }

  const blankForm = () => ({
    orderNumber: "", supplierName: "",
    orderDate: getTodayIST(),
    dueDate: "", status: "pending" as const, branch: "",
    farmerId: "", farmerMobile: "", farmLocation: "", vehicleId: "",
    birdType: DEFAULT_BIRD_TYPE, purchaseMode: "cage" as const, totalWeight: "", totalBirds: "",
    purchasePaymentStatus: "pending" as const, ratePerKg: "",
    transportCharges: "", otherCharges: "", notes: "",
  })

  const fetchNextOrderNumber = async () => {
    try {
      const data = await purchasesApi.getNextOrderNumber()
      return data?.nextOrderNumber || ""
    } catch {
      return ""
    }
  }

  const openNewPurchase = () => {
    const session = ++formSession.current
    setEditingId(null)
    setAllowEditBillNo(false)
    setInvoiceFile(null)
    setExistingAttachment(null)
    setCages([emptyCage()])
    setPayments([emptyPayment()])
    setFormData(blankForm())
    setShowDialog(true)
    void fetchNextOrderNumber().then((nextNumber) => {
      if (formSession.current !== session) return
      if (!nextNumber) {
        toast.error("Purchase bill number could not be generated. Close the form and try again.")
        return
      }
      setFormData((prev) => ({ ...prev, orderNumber: nextNumber }))
    })
  }

  const resetForm = () => {
    formSession.current += 1
    setFormData(blankForm())
    setCages([emptyCage()])
    setPayments([emptyPayment()])
    setEditingId(null)
    setInvoiceFile(null)
    setExistingAttachment(null)
    setAllowEditBillNo(false)
  }

  const handleFarmerChange = (farmerId: string) => {
    const f = farmers.find(f => f.id === farmerId)
    if (f) setFormData(prev => ({ ...prev, farmerId, supplierName: f.name, farmerMobile: f.phone || "", farmLocation: f.address || "" }))
  }

  const handleEdit = async (purchase: ApiPurchaseOrder) => {
    formSession.current += 1
    // Fetch full detail to get cages and payments
    let full: ApiPurchaseOrder = purchase
    try {
      full = await purchasesApi.getOne(purchase.id)
    } catch { /* fallback to list data */ }

    setFormData({
      orderNumber: full.orderNumber,
      supplierName: full.supplierName,
      orderDate: full.orderDate,
      dueDate: full.dueDate || "",
      status: full.status,
      branch: (full as any).branch || "",
      farmerId: full.farmerId || "",
      farmerMobile: full.farmerMobile || "",
      farmLocation: full.farmLocation || "",
      vehicleId: full.vehicleId || "",
      birdType: normalizeBirdTypeUi(full.birdType),
      purchaseMode: full.purchaseMode === "bulk" ? "bulk" : "cage",
      totalWeight: String(full.totalWeight || ""),
      totalBirds: full.totalBirds != null ? String(full.totalBirds) : "",
      purchasePaymentStatus: full.purchasePaymentStatus || "pending",
      ratePerKg: String(full.ratePerKg || ""),
      transportCharges: String(full.transportCharges || ""),
      otherCharges: String((full as any).otherCharges || ""),
      notes: full.notes || "",
    })
    setCages(full.cages && full.cages.length > 0
      ? full.cages.map(c => ({ cageId: c.cageId || "", numberOfBirds: String(c.numberOfBirds), cageWeight: String((c as any).purchaseWeight || c.cageWeight || "") }))
      : [emptyCage()])
    setPayments((full as any).payments && (full as any).payments.length > 0
      ? (full as any).payments.map((p: any) => ({ mode: p.paymentMode as PaymentMode, amount: String(p.amount), isAdvance: p.isAdvance ?? false }))
      : [emptyPayment()])
    setEditingId(full.id)
    setInvoiceFile(null)
    setExistingAttachment(full.invoiceAttachment || null)
    setShowDialog(true)
  }

  // Cage helpers
  const addCage = () => setCages(prev => [...prev, emptyCage()])
  const removeCage = (i: number) => setCages(prev => prev.filter((_, idx) => idx !== i))
  const updateCage = (i: number, field: string, value: string) => setCages(prev => prev.map((c, idx) => idx === i ? { ...c, [field]: value } : c))

  // Payment helpers
  const addPayment = () => setPayments(prev => [...prev, emptyPayment()])
  const removePayment = (i: number) => setPayments(prev => prev.filter((_, idx) => idx !== i))
  const updatePayment = (i: number, field: keyof PaymentRow, value: string | boolean) => setPayments(prev => prev.map((p, idx) => idx === i ? { ...p, [field]: value } : p))

  // Calculations
  const isBulkPurchase = formData.purchaseMode === "bulk"
  const totalWeight = isBulkPurchase
    ? (parseFloat(formData.totalWeight) || 0)
    : cages.reduce((s, c) => s + (parseFloat(c.cageWeight) || 0), 0)
  const totalAmount = totalWeight * (parseFloat(formData.ratePerKg) || 0)
  const transportCharges = parseFloat(formData.transportCharges) || 0
  const otherCharges = parseFloat(formData.otherCharges) || 0
  const grossAmount = totalAmount + transportCharges + otherCharges
  const netAmount = grossAmount
  const totalPaymentMade = payments.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0)
  const balanceAmount = Math.max(0, netAmount - totalPaymentMade)
  const autoPaymentStatus = derivePaymentStatus(netAmount, totalPaymentMade)
  const advanceCredit = advanceFromOverpayment(netAmount, totalPaymentMade)

  useEffect(() => {
    if (formData.purchasePaymentStatus === autoPaymentStatus) return
    setFormData((prev) => ({ ...prev, purchasePaymentStatus: autoPaymentStatus }))
  }, [autoPaymentStatus, formData.purchasePaymentStatus])

  const handleSave = async () => {
    if (!editingId && !canCreate("purchases")) {
      toast.error("You only have view permission for purchases")
      return
    }
    const billNo = formData.orderNumber.trim()
    if (!billNo || billNo === "PO" || billNo === "PO-") {
      toast.error("Purchase bill number is missing. Close the form and open it again.")
      return
    }
    if (!formData.orderDate) {
      toast.error("Purchase date is required")
      return
    }
    if (!formData.supplierName.trim() || (!editingId && !formData.farmerId)) {
      toast.error("Farmer name is required")
      return
    }
    const validCages = isBulkPurchase
      ? []
      : cages.filter(c => Number(c.numberOfBirds) > 0 && Number(c.cageWeight) > 0)
        .map(c => ({ cageId: c.cageId || undefined, numberOfBirds: parseInt(c.numberOfBirds) || 0, cageWeight: parseFloat(c.cageWeight) || 0 }))
    if (!editingId && !isBulkPurchase && validCages.length === 0) {
      toast.error("Add at least one cage with birds and weight")
      return
    }
    if (!editingId && isBulkPurchase && !(totalWeight > 0)) {
      toast.error("Enter total weight in kg")
      return
    }
    if (!editingId && !(parseFloat(formData.ratePerKg) > 0)) {
      toast.error("Rate per kg is required")
      return
    }
    try {
      setLoading(true)
      const validPayments = payments.filter(p => p.amount && parseFloat(p.amount) > 0)
        .map(p => ({ paymentMode: p.mode, amount: p.amount, isAdvance: p.isAdvance }))

      const payload: any = {
        orderNumber: formData.orderNumber,
        supplierName: formData.supplierName,
        orderDate: formData.orderDate,
        dueDate: formData.dueDate || undefined,
        status: formData.status,
        branch: formData.branch || undefined,
        farmerId: formData.farmerId || undefined,
        farmerMobile: formData.farmerMobile || undefined,
        farmLocation: formData.farmLocation || undefined,
        vehicleId: formData.vehicleId || undefined,
        birdType: formData.birdType || DEFAULT_BIRD_TYPE,
        purchaseMode: formData.purchaseMode || "cage",
        totalBirds: isBulkPurchase && formData.totalBirds ? parseInt(formData.totalBirds, 10) || undefined : undefined,
        totalWeight: String(totalWeight),
        ratePerKg: formData.ratePerKg || undefined,
        transportCharges: formData.transportCharges || undefined,
        otherCharges: formData.otherCharges || undefined,
        purchasePaymentStatus: autoPaymentStatus,
        notes: formData.notes || undefined,
        cages: validCages,
        payments: validPayments,
      }

      let saved: ApiPurchaseOrder
      if (editingId) {
        saved = await purchasesApi.update(editingId, payload)
        toast.success("Purchase order updated")
      } else {
        saved = await purchasesApi.create(payload)
        toast.success("Purchase order created")
      }

      if (invoiceFile && saved?.id) {
        try {
          setUploadingFile(true)
          await purchasesApi.uploadInvoice(saved.id, invoiceFile)
          toast.success("Invoice attachment uploaded")
        } catch (error: any) { toast.error(error?.message || "Order saved but file upload failed") }
        finally { setUploadingFile(false) }
      }

      await fetchPurchases()
      await resetForm()
      setShowDialog(false)
    } catch (error: any) {
      toast.error(error.message || "Failed to save purchase order")
    } finally { setLoading(false) }
  }

  const handlePrintPurchase = async (purchase: ApiPurchaseOrder) => {
    const org = await fetchOrgInfo()
    const invoiceNumber = purchase.orderNumber || "PO-2026-000000"
    const invoiceDate = formatDate(purchase.orderDate)
    const dueDate = purchase.dueDate ? formatDate(purchase.dueDate) : "—"
    const totalWeight = Number(purchase.totalWeight || 0)
    const rate = Number(purchase.ratePerKg || 0)
    const birdAmount = totalWeight * rate
    const transportCharges = Number(purchase.transportCharges || 0)
    const otherCharges = Number((purchase as any).otherCharges || 0)
    const subtotal = birdAmount + transportCharges + otherCharges
    const netAmount = Number(purchase.netAmount || purchase.totalAmount || subtotal)
    const balance = Number(purchase.balanceAmount || 0)
    const payments = Array.isArray((purchase as any).payments) ? (purchase as any).payments : []
    const cages = Array.isArray(purchase.cages) ? purchase.cages : []
    const barcodeBars = Array.from({ length: 36 }, (_, i) => `<span style="height:${10 + (i % 5) * 3}px"></span>`).join("")

    const invoiceHtml = `
      <div class="invoice-shell">
        <div class="header-row">
          <div class="brand-block">
            <div class="logo-mark">${escapeHtml(orgInitials(org.name))}</div>
            <div>
              <div class="brand-name">${escapeHtml(org.name || "Business")}</div>
              <div class="brand-sub">Purchase Invoice${org.location ? ` • ${escapeHtml(org.location)}` : ""}</div>
            </div>
          </div>
          <div class="invoice-meta">
            <div class="invoice-title">Invoice</div>
            <div class="meta-row"><span>Invoice No</span><strong>${invoiceNumber}</strong></div>
            <div class="meta-row"><span>Invoice Date</span><strong>${invoiceDate}</strong></div>
            <div class="meta-row"><span>Due Date</span><strong>${dueDate}</strong></div>
            <div class="status-pill">${(purchase.purchasePaymentStatus || "pending").toUpperCase()}</div>
          </div>
        </div>

        <div class="divider"></div>

        <div class="info-grid">
          <div class="card">
            <div class="card-title">Supplier Information</div>
            <div class="customer-name">${purchase.supplierName || "—"}</div>
            <div class="info-list">
              <div class="info-item"><span class="label">Phone</span><span class="value">${purchase.farmerMobile || "—"}</span></div>
              <div class="info-item"><span class="label">Location</span><span class="value">${purchase.farmLocation || "—"}</span></div>
              <div class="info-item"><span class="label">Branch</span><span class="value">${(purchase as any).branch || "—"}</span></div>
              <div class="info-item"><span class="label">Chicken type</span><span class="value">${birdTypePrintBadge(purchase.birdType)}</span></div>
            </div>
          </div>

          <div class="card summary-card">
            <div class="card-title">Invoice Summary</div>
            <div class="summary-row"><span>Total Weight</span><strong>${totalWeight.toFixed(2)} kg</strong></div>
            <div class="summary-row"><span>Rate/Kg</span><strong>₹${rate.toFixed(2)}</strong></div>
            <div class="summary-row grand"><span>Net Amount</span><strong>₹${netAmount.toFixed(2)}</strong></div>
            <div class="summary-row"><span>Balance</span><strong>₹${balance.toFixed(2)}</strong></div>
          </div>
        </div>

        <div class="section">
          <div class="card-title">Invoice Details</div>
          <table class="invoice-table">
            <thead>
              <tr>
                <th>Cage ID</th>
                <th>Birds</th>
                <th>Weight (kg)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${purchase.purchaseMode === "bulk"
                ? `<tr><td>BULK</td><td>${purchase.totalBirds ?? "-"}</td><td>${Number(purchase.totalWeight || 0).toFixed(2)}</td><td>lot</td></tr>`
                : cages.length > 0 ? cages.map((c, idx) => `
                <tr>
                  <td>${c.cageId || `CAGE-${idx + 1}`}</td>
                  <td>${c.numberOfBirds || 0}</td>
                  <td>${Number((c as any).purchaseWeight || c.cageWeight || 0).toFixed(2)}</td>
                  <td>${c.status || "pending"}</td>
                </tr>
              `).join('') : '<tr><td colspan="4">No cage details available</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="bottom-grid">
          <div class="card notes-card" style="display:flex; flex-direction:column; justify-content:space-between;">
            <div class="card-title">Notes / Terms & Conditions</div>
            <div class="terms">${purchase.notes ? String(purchase.notes).replace(/\n/g, '<br/>') : 'Payment due within 7 days. All disputes to be resolved within business days.'}</div>
          </div>
          <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
            <div class="signature-row">
              <div class="signature-block">
                <div class="signature-line"></div>
                <div class="label">Authorized Signature</div>
              </div>
            </div>
          </div>
        </div>

        <div class="footer-row">
          <div class="barcode">${barcodeBars}</div>
          <div class="thank-you">Thank You For Your Business</div>
        </div>
      </div>
    `

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Invoice - ${invoiceNumber}</title>
          <style>
            body { font-family: Inter, Arial, sans-serif; margin: 0; padding: 0; color: #111; background: #f4f4f5; }
            @page { size: A4 portrait; margin: 8mm; }
            .page { width: 100%; max-width: 210mm; margin: 0 auto; padding: 0; }
            .invoice-shell { position: relative; background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 18px 20px 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.05); min-height: 135mm; }
            .header-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
            .brand-block { display: flex; align-items: center; gap: 10px; }
            .logo-mark { width: 44px; height: 44px; border-radius: 12px; background: #111; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; letter-spacing: 0.08em; }
            .brand-name { font-size: 17px; font-weight: 700; color: #111; }
            .brand-sub { font-size: 11px; color: #6b7280; margin-top: 2px; }
            .invoice-meta { text-align: right; min-width: 210px; }
            .invoice-title { font-size: 20px; font-weight: 700; margin-bottom: 6px; color: #111; }
            .meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: #4b5563; margin-top: 3px; }
            .meta-row strong { color: #111; }
            .status-pill { display: inline-block; margin-top: 8px; padding: 6px 10px; border-radius: 999px; background: #22C55E; color: #fff; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; }
            .divider { height: 1px; background: #e5e7eb; margin: 12px 0; }
            .info-grid { display: grid; grid-template-columns: 1fr 0.8fr; gap: 12px; }
            .card { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px; }
            .card-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #111827; margin-bottom: 8px; }
            .customer-name { font-size: 15px; font-weight: 700; color: #111827; margin-bottom: 8px; }
            .info-list { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
            .info-item { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #4b5563; }
            .info-item .label { color: #6b7280; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; min-width: 70px; }
            .info-item .value { font-weight: 700; color: #111827; text-align: right; }
            .summary-card { background: #f8fafc; color: #111827; border-color: #e5e7eb; }
            .summary-card .card-title, .summary-card .summary-row span, .summary-card .summary-row strong { color: #111827; }
            .summary-row { display: flex; justify-content: space-between; font-size: 12px; margin-top: 7px; align-items: center; font-weight: 600; }
            .summary-row.grand { font-size: 13px; font-weight: 700; padding: 7px 8px; border-top: 1px solid rgba(17,24,39,0.12); margin-top: 8px; background: #e2e8f0; border-radius: 8px; }
            .section { margin-top: 12px; }
            .invoice-table { width: 100%; border-collapse: collapse; margin-top: 6px; border: 1px solid #e5e7eb; }
            .invoice-table th, .invoice-table td { border-bottom: 1px solid #e5e7eb; padding: 8px 8px; text-align: left; font-size: 11px; }
            .invoice-table th { background: #f4f4f5; font-weight: 700; color: #111; }
            .invoice-table tr:nth-child(even) { background: #fbfbfb; }
            .bottom-grid { display: grid; grid-template-columns: 0.95fr 1.05fr; gap: 12px; margin-top: 12px; }
            .terms { font-size: 10px; line-height: 1.5; color: #4b5563; }
            .signature-row { display: flex; justify-content: space-between; gap: 10px; margin-top: 12px; }
            .signature-block { flex: 1; }
            .signature-line { height: 28px; border-bottom: 1px solid #111; margin-bottom: 6px; }
            .stamp { height: 42px; border: 1px solid #111; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: #111; margin-bottom: 6px; }
            .label { font-size: 9px; color: #4b5563; text-transform: uppercase; letter-spacing: 0.08em; }
            .footer-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 12px; border-top: 1px solid #e5e7eb; padding-top: 10px; }
            .barcode { display: flex; align-items: flex-end; gap: 2px; }
            .barcode span { display: inline-block; width: 2px; background: #111; border-radius: 999px; }
            .thank-you { font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #111; }
            @media print { body { background: #fff; } .page { padding: 0; } .invoice-shell { box-shadow: none; border: 1px solid #ddd; min-height: auto; } }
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

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this purchase order?")) return
    try {
      setLoading(true)
      await purchasesApi.delete(id)
      toast.success("Deleted")
      await fetchPurchases()
    } catch { toast.error("Failed to delete") }
    finally { setLoading(false) }
  }

  const filtered = useMemo(() => [...purchases], [purchases])

  const stats = useMemo(() => ({
    total: totalRecords || summaryTotals.count || filtered.length,
    totalBirds: filtered.reduce((s, p) => s + (p.purchaseMode === "bulk"
      ? Number(p.totalBirds || 0)
      : (p.cages || []).reduce((cs, c) => cs + Number(c.numberOfBirds || 0), 0)), 0),
    totalValue: summaryTotals.totalAmount || filtered.reduce((s, p) => s + Number(p.netAmount || p.totalAmount || 0), 0),
    totalPaid: summaryTotals.totalPaid || filtered.reduce((s, p) => s + Number(p.totalPaymentMade || 0), 0),
  }), [filtered, summaryTotals, totalRecords])

  function FarmerSearch({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
    const [query, setQuery] = useState("")
    const [open, setOpen] = useState(false)
    const selected = farmers.find(f => f.id === value)
    const filtered = farmers.filter(f => f.name.toLowerCase().includes(query.toLowerCase()))
    return (
      <div className="relative">
        <Input
          value={open ? query : (selected?.name || "")}
          onChange={e => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => { setQuery(""); setOpen(true) }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={`Search farmer (${farmers.length} available)`}
          disabled={disabled}
        />
        {open && (
          <div className="absolute z-50 w-full mt-1 bg-white border rounded-md shadow-lg max-h-48 overflow-y-auto">
            {filtered.length === 0
              ? <div className="px-3 py-2 text-sm text-muted-foreground">No farmers found</div>
              : filtered.map(f => (
                <div key={f.id} className="px-3 py-2 text-sm cursor-pointer hover:bg-gray-100"
                  onMouseDown={() => { onChange(f.id); setOpen(false) }}>
                  {f.name}
                </div>
              ))}
          </div>
        )}
      </div>
    )
  }

  if (!mounted) return null

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Purchase Orders</h1>
            <p className="text-muted-foreground">Manage your purchase orders</p>
          </div>
          <Dialog open={showDialog} onOpenChange={setShowDialog}>
            {canCreate("purchases") && (
            <DialogTrigger asChild>
              <Button onClick={openNewPurchase} className="shrink-0 self-start sm:self-auto"><Plus className="mr-0" size={20} />Add New Purchase</Button>
            </DialogTrigger>
            )}
            <DialogContent className="max-sm:max-w-[calc(100%-2rem)] sm:max-w-xl lg:max-w-2xl xl:max-w-4xl max-h-[90vh] flex flex-col" aria-describedby="purchase-dialog-desc">
              <DialogHeader>
                <DialogTitle>{editingId ? "Edit Purchase Order" : "New Purchase Order"}</DialogTitle>
                <p id="purchase-dialog-desc" className="sr-only">Purchase order form</p>
              </DialogHeader>
              <div className="space-y-5 overflow-y-auto flex-1 pr-1 pb-2">

                {/* Section 1: Header Information */}
                <Card className="border-blue-200">
                  <CardHeader className="bg-blue-50 border-b border-blue-100 py-3">
                    <CardTitle className="text-blue-900 text-base">Section 1: Header Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>Purchase Bill No *</Label>
                          <label className="flex items-center gap-2 text-xs cursor-pointer">
                            <input type="checkbox" checked={allowEditBillNo} onChange={e => setAllowEditBillNo(e.target.checked)} className="cursor-pointer" />
                            <span>Edit manually</span>
                          </label>
                        </div>
                        <div className="flex">
                          <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-gray-300 bg-gray-50 text-gray-500 text-sm">PO-</span>
                          <Input
                            value={formData.orderNumber.replace('PO-', '')}
                            onChange={e => setFormData(prev => ({ ...prev, orderNumber: 'PO-' + e.target.value }))}
                            placeholder="Auto-generating..."
                            className="rounded-l-none bg-gray-50"
                            disabled={loading || !allowEditBillNo}
                            readOnly={!allowEditBillNo}
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Purchase Date *</Label>
                        <DatePicker value={formData.orderDate} onChange={date => setFormData(prev => ({ ...prev, orderDate: date }))} disabled={loading} todayOnly />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Branch</Label>
                      <Input value={formData.branch} onChange={e => setFormData(prev => ({ ...prev, branch: e.target.value }))} placeholder="Branch name" disabled={loading} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Farmer Name *</Label>
                        <FarmerSearch value={formData.farmerId} onChange={handleFarmerChange} disabled={loading} />
                      </div>
                      <div className="space-y-2">
                        <Label>Farmer Mobile</Label>
                        <Input value={formData.farmerMobile} placeholder="Auto-filled" disabled className="bg-gray-50" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Farm Location</Label>
                        <Input value={formData.farmLocation} placeholder="Auto-filled" disabled className="bg-gray-50" />
                      </div>
                      <div className="space-y-2">
                        <Label>Vehicle No</Label>
                        <Select value={formData.vehicleId} onValueChange={v => setFormData(prev => ({ ...prev, vehicleId: v }))} disabled={loading}>
                          <SelectTrigger><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                          <SelectContent>{vehicles.map(v => <SelectItem key={v.id} value={v.id}>{v.vehicleNumber}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Purchase type</Label>
                        <Select
                          value={formData.purchaseMode}
                          onValueChange={(v) => setFormData((prev) => ({ ...prev, purchaseMode: v as "cage" | "bulk" }))}
                          disabled={loading || !!editingId}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="cage">Cage</SelectItem>
                            <SelectItem value="bulk">Bulk (by kg)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Chicken type *</Label>
                        <Select
                          value={formData.birdType}
                          onValueChange={(v) => setFormData((prev) => ({ ...prev, birdType: normalizeBirdTypeUi(v) }))}
                          disabled={loading}
                        >
                          <SelectTrigger className={`w-full ${birdTypeTone(formData.birdType).trigger}`}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {BIRD_TYPES.map((t) => (
                              <SelectItem key={t.value} value={t.value} className={birdTypeTone(t.value).text}>
                                <BirdTypeOption value={t.value} />
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Attach Bill (PDF/JPG/PNG)</Label>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm ${loading ? "pointer-events-none opacity-50" : "cursor-pointer hover:bg-gray-50"}`}>
                          <Paperclip size={14} /> Choose File
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                            className="sr-only"
                            disabled={loading}
                            onChange={e => {
                              const file = e.target.files?.[0] || null
                              if (file && !/\.(pdf|jpe?g|png)$/i.test(file.name) && !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
                                toast.error("Only PDF, JPG, and PNG files can be attached")
                                e.target.value = ""
                                return
                              }
                              if (file && file.size > 10 * 1024 * 1024) {
                                toast.error("File must be 10 MB or smaller")
                                e.target.value = ""
                                return
                              }
                              setInvoiceFile(file)
                            }}
                          />
                        </label>
                        {invoiceFile && (
                          <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 px-3 py-1 rounded">
                            <span>{invoiceFile.name}</span>
                            <button type="button" onClick={() => { setInvoiceFile(null); if (fileInputRef.current) fileInputRef.current.value = "" }}><X size={12} /></button>
                          </div>
                        )}
                        {!invoiceFile && existingAttachment && (
                          <a href={attachmentHref(existingAttachment)} target="_blank" rel="noreferrer" className="text-sm text-blue-700 underline">
                            View attached bill
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Notes</Label>
                      <Textarea value={formData.notes} onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))} placeholder="Additional notes" rows={2} disabled={loading} />
                    </div>
                  </CardContent>
                </Card>

                {/* Section 2: Bird Details */}
                <Card className={birdTypeTone(formData.birdType).panel}>
                  <CardHeader className={`border-b py-3 ${birdTypeTone(formData.birdType).header}`}>
                    <CardTitle className={`text-base ${birdTypeTone(formData.birdType).title}`}>Section 2: Bird Details ({birdTypeLabel(formData.birdType)})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    {!isBulkPurchase && (
                    <div className="space-y-3">
                      <div className="hidden sm:grid grid-cols-3 gap-4">
                        <Label className="text-sm font-medium">Cage ID</Label>
                        <Label className="text-sm font-medium">Number of Birds *</Label>
                        <Label className="text-sm font-medium">Cage Weight (Kg) *</Label>
                      </div>
                      {cages.map((cage, i) => (
                        <div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <Input placeholder="Cage ID" value={cage.cageId} onChange={e => updateCage(i, "cageId", e.target.value)} disabled={loading} />
                          <Input type="number" placeholder="Birds" value={cage.numberOfBirds} onChange={e => updateCage(i, "numberOfBirds", e.target.value)} disabled={loading} onWheel={(e) => e.currentTarget.blur()}  />
                          <div className="flex gap-1">
                            <Input type="number" step="0.01" placeholder="Weight" value={cage.cageWeight} onChange={e => updateCage(i, "cageWeight", e.target.value)} disabled={loading} onWheel={(e) => e.currentTarget.blur()}  />
                            {cages.length > 1 && <Button type="button" variant="ghost" size="sm" onClick={() => removeCage(i)} className="px-2 text-red-500"><X size={14} /></Button>}
                          </div>
                        </div>
                      ))}
                      <Button type="button" variant="outline" size="sm" onClick={addCage} disabled={loading}>
                        <Plus size={14} className="mr-1" /> Add Cage
                      </Button>
                    </div>
                    )}

                    {isBulkPurchase && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Total Weight (Kg) *</Label>
                        <Input type="number" step="0.01" value={formData.totalWeight} onChange={e => setFormData(prev => ({ ...prev, totalWeight: e.target.value }))} placeholder="0.00" disabled={loading} onWheel={(e) => e.currentTarget.blur()} />
                      </div>
                      <div className="space-y-2">
                        <Label>Birds (optional)</Label>
                        <Input type="number" value={formData.totalBirds} onChange={e => setFormData(prev => ({ ...prev, totalBirds: e.target.value }))} placeholder="0" disabled={loading} onWheel={(e) => e.currentTarget.blur()} />
                      </div>
                    </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {!isBulkPurchase && (
                      <div className="space-y-2">
                        <Label>Total Weight (Kg)</Label>
                        <Input value={totalWeight.toFixed(2)} disabled className="bg-gray-50" />
                      </div>
                      )}
                      <div className="space-y-2">
                        <Label>Rate per Kg (₹) *</Label>
                        <Input type="number" step="0.01" value={formData.ratePerKg} onChange={e => setFormData(prev => ({ ...prev, ratePerKg: e.target.value }))} placeholder="0.00" disabled={loading} onWheel={(e) => e.currentTarget.blur()}  />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Bird Amount (₹)</Label>
                      <Input value={`₹${totalAmount.toFixed(2)}`} disabled className="bg-gray-50 font-semibold" />
                    </div>
                  </CardContent>
                </Card>

                {/* Section 3: Payment */}
                <Card className="border-purple-200">
                  <CardHeader className="bg-purple-50 border-b border-purple-100 py-3">
                    <CardTitle className="text-purple-900 text-base">Section 3: Payment</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>Payment Status</Label>
                      <Select value={autoPaymentStatus} disabled>
                        <SelectTrigger className="w-full sm:w-[200px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="paid">Paid</SelectItem>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value="partial">Partial</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[11px] text-muted-foreground">
                        Auto: exact = Paid, less = Partial, none = Pending. Extra becomes advance.
                      </p>
                    </div>

                    {/* Net Amount display */}
                    <div className="bg-gray-50 border rounded p-3 flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-700">Net Amount (Total Weight +� Rate)</span>
                      <span className="text-lg font-bold text-green-700">₹{netAmount.toFixed(2)}</span>
                    </div>

                    <div className="space-y-3">
                      <Label className="text-sm font-semibold">Payment Breakdown</Label>
                      <div className="hidden sm:grid grid-cols-[1fr_1fr_auto] gap-4 items-center">
                        <Label className="text-sm font-medium">Payment Mode</Label>
                        <Label className="text-sm font-medium">Amount (₹)</Label>
                        <Label className="text-sm font-medium">Advance?</Label>
                      </div>
                      {payments.map((p, i) => (
                        <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-4 items-center">
                          <Select value={p.mode} onValueChange={v => updatePayment(i, "mode", v)} disabled={loading}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="cash">Cash</SelectItem>
                              <SelectItem value="upi">UPI</SelectItem>
                              <SelectItem value="card">Card</SelectItem>
                              <SelectItem value="cheque">Cheque</SelectItem>
                              <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                            </SelectContent>
                          </Select>
                          <div className="flex gap-1">
                            <Input type="number" step="0.01" placeholder="0.00" value={p.amount} onChange={e => updatePayment(i, "amount", e.target.value)} disabled={loading} onWheel={(e) => e.currentTarget.blur()} />
                            {payments.length > 1 && <Button type="button" variant="ghost" size="sm" onClick={() => removePayment(i)} className="px-2 text-red-500"><X size={14} /></Button>}
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              id={`advance-${i}`}
                              checked={p.isAdvance}
                              onChange={e => updatePayment(i, "isAdvance", e.target.checked)}
                              disabled={loading}
                              className="w-4 h-4 accent-blue-600 cursor-pointer"
                            />
                            {p.isAdvance && (
                              <span className="text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded">Advance</span>
                            )}
                          </div>
                        </div>
                      ))}
                      <Button type="button" variant="outline" size="sm" onClick={addPayment} disabled={loading}>
                        <Plus size={14} className="mr-1" /> Add Payment
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                      <div className="space-y-2">
                        <Label>Total Payment Made (₹)</Label>
                        <Input value={`₹${totalPaymentMade.toFixed(2)}`} disabled className="bg-gray-50 font-semibold text-green-700" />
                      </div>
                      <div className="space-y-2">
                        <Label>Balance Amount (₹)</Label>
                        <Input value={`₹${balanceAmount.toFixed(2)}`} disabled className="bg-gray-50 font-semibold text-red-600" />
                      </div>
                    </div>
                    {advanceCredit > 0.001 && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                        Extra ₹{advanceCredit.toFixed(2)} will be added to this farmer&apos;s advance balance.
                      </div>
                    )}
                  </CardContent>
                </Card>

                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => setShowDialog(false)} disabled={loading}>Cancel</Button>
                  <Button onClick={handleSave} disabled={loading || uploadingFile} className="bg-green-600 hover:bg-green-700">
                    {loading || uploadingFile ? "Saving..." : editingId ? "Update" : "Create Purchase Order"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 [&>*]:break-words">
  <Card>
    <CardHeader className="pb-2">
      <div className="flex items-start justify-between gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Total Purchases
        </CardTitle>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
          <ShoppingCart size={17} />
        </span>
      </div>
    </CardHeader>
    <CardContent>
      <div className="text-xl sm:text-2xl font-bold text-blue-600">
        {stats.total}
      </div>
    </CardContent>
  </Card>

  <Card>
    <CardHeader className="pb-2">
      <div className="flex items-start justify-between gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Total Birds
        </CardTitle>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400">
          <Bird size={17} />
        </span>
      </div>
    </CardHeader>
    <CardContent>
      <div className="text-xl sm:text-2xl font-bold text-purple-600">
        {stats.totalBirds}
      </div>
    </CardContent>
  </Card>

  <Card>
    <CardHeader className="pb-2">
      <div className="flex items-start justify-between gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Total Value (₹)
        </CardTitle>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
          <IndianRupee size={17} />
        </span>
      </div>
    </CardHeader>
    <CardContent>
      <div className="text-xl sm:text-2xl font-bold text-orange-600">
        ₹{stats.totalValue.toFixed(2)}
      </div>
    </CardContent>
  </Card>

  <Card>
    <CardHeader className="pb-2">
      <div className="flex items-start justify-between gap-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Total Paid (₹)
        </CardTitle>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-400">
          <Wallet size={17} />
        </span>
      </div>
    </CardHeader>
    <CardContent>
      <div className="text-xl sm:text-2xl font-bold text-green-600">
        ₹{stats.totalPaid.toFixed(2)}
      </div>
    </CardContent>
  </Card>
</div>

        {/* Table */}
        <Card className="rounded-2xl p-4 print:hidden">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div className="md:w-[320px]">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input placeholder="Search by bill no, farmer..." value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1) }} className="h-10 rounded-full pl-9 w-full sm:w-[220px] md:w-[320px]" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 mb-1">
                <Calendar size={12} /> From
              </label>
              <Input type="date" className="w-full sm:w-[160px] h-10 rounded-full" value={dateRangeStart ? `${dateRangeStart.getFullYear()}-${String(dateRangeStart.getMonth() + 1).padStart(2, "0")}-${String(dateRangeStart.getDate()).padStart(2, "0")}` : ""} onChange={(e) => { const v = e.target.value; if (v) { const [y, m, d] = v.split("-").map(Number); setDateRangeStart(new Date(y, m - 1, d)); setCurrentPage(1) } else { setDateRangeStart(undefined); setCurrentPage(1) } }} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 mb-1">
                <Calendar size={12} /> To
              </label>
              <Input type="date" className="w-full sm:w-[160px] h-10 rounded-full" value={dateRangeEnd ? `${dateRangeEnd.getFullYear()}-${String(dateRangeEnd.getMonth() + 1).padStart(2, "0")}-${String(dateRangeEnd.getDate()).padStart(2, "0")}` : ""} onChange={(e) => { const v = e.target.value; if (v) { const [y, m, d] = v.split("-").map(Number); setDateRangeEnd(new Date(y, m - 1, d)); setCurrentPage(1) } else { setDateRangeEnd(undefined); setCurrentPage(1) } }} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Status</label>
              <Select value={filterPaymentStatus || '__all__'} onValueChange={v => { setFilterPaymentStatus(v === '__all__' ? '' : v); setCurrentPage(1) }}>
                <SelectTrigger className="rounded-full h-10 w-[160px]">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All Status</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </Card>

        <Card>
          <CardContent>
            {loading && purchases.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">Loading...</p>
            ) : filtered.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">No purchase orders found</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="font-bold">Purchase Bill No</TableHead>
                      <TableHead className="font-bold">Supplier</TableHead>
                      <TableHead className="font-bold">Type</TableHead>
                      <TableHead className="font-bold">Date</TableHead>
                      <TableHead className="font-bold">Total Weight</TableHead>
                      <TableHead className="font-bold">Birds</TableHead>
                      <TableHead className="font-bold">Rate/Kg</TableHead>
                      <TableHead className="font-bold">Net Amount</TableHead>
                      <TableHead className="font-bold">Payment Status</TableHead>
                      <TableHead className="font-bold">Balance</TableHead>
                      <TableHead className="font-bold">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map(p => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span>{p.orderNumber}</span>
                            {p.purchaseMode === "bulk" && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-800">Bulk</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>{p.supplierName}</TableCell>
                        <TableCell>
                          <BirdTypeBadge value={p.birdType} />
                        </TableCell>
                        <TableCell>{formatDate(p.orderDate)}</TableCell>
                        <TableCell>{Number(p.totalWeight || 0).toFixed(2)} kg</TableCell>
                        <TableCell>
                          {p.purchaseMode === "bulk"
                            ? (p.totalBirds != null ? p.totalBirds : "—")
                            : (p.cages || []).reduce((s: number, c: any) => s + Number(c.numberOfBirds || 0), 0)}
                        </TableCell>
                        <TableCell>₹{Number(p.ratePerKg || 0).toFixed(2)}</TableCell>
                        <TableCell>₹{Number(p.netAmount || p.totalAmount || 0).toFixed(2)}</TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            p.purchasePaymentStatus === "paid" ? "bg-green-100 text-green-800" :
                            p.purchasePaymentStatus === "partial" ? "bg-yellow-100 text-yellow-800" :
                            "bg-red-100 text-red-800"
                          }`}>{p.purchasePaymentStatus}</span>
                        </TableCell>
                        <TableCell>₹{Number(p.balanceAmount || 0).toFixed(2)}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="sm" onClick={() => handlePrintPurchase(p)}><Printer size={14} /></Button>
                            <Button variant="ghost" size="sm" onClick={async () => {
                              const requestedId = p.id
                              setViewingPurchase(p)
                              setShowInvoiceModal(true)
                              setLoadingPreview(true)
                              try {
                                const full = await purchasesApi.getOne(requestedId)
                                setViewingPurchase((current) => {
                                  if (!current || current.id !== requestedId) return current
                                  return {
                                    ...full,
                                    purchasePaymentStatus: full.purchasePaymentStatus || p.purchasePaymentStatus,
                                  }
                                })
                              } catch { /* keep list data */ }
                              finally { setLoadingPreview(false) }
                            }}><Eye size={14} /></Button>
                            {canUpdate('purchases') && (
                              <Button variant="ghost" size="sm" onClick={() => handleEdit(p)}><Edit2 size={14} /></Button>
                            )}
                            {canDelete('purchases') && (
                              <Button variant="ghost" size="sm" onClick={() => handleDelete(p.id)} className="text-red-500"><Trash2 size={14} /></Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {totalRecords > pageSize && (
              <div className="flex flex-col gap-3 border-t pt-4 mt-4 md:flex-row md:items-center md:justify-between">
                <div className="text-sm text-gray-500">
                  Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, totalRecords)} of {totalRecords} entries
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1 || loading}>
                    <ChevronLeft size={16} />
                  </Button>
                  <Button variant="default" size="sm" disabled>{currentPage}</Button>
                  <Button variant="outline" size="sm" onClick={() => setCurrentPage(p => p + 1)} disabled={currentPage * pageSize >= totalRecords || loading}>
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Invoice View Modal */}
        {showInvoiceModal && viewingPurchase && (
          <Dialog open={showInvoiceModal} onOpenChange={setShowInvoiceModal}>
            <DialogContent className="sm:max-w-2xl max-sm:max-w-[calc(100%-2rem)] max-h-[90vh] flex flex-col">
              <DialogHeader>
                <DialogTitle>Purchase Bill {viewingPurchase.orderNumber}</DialogTitle>
              </DialogHeader>
              <div className="overflow-y-auto flex-1 space-y-4 text-sm">
                {loadingPreview && (
                  <div className="text-center py-4 text-muted-foreground text-sm">Loading full details...</div>
                )}
                <div className="grid grid-cols-2 gap-2 border p-3 rounded text-xs">
                  <div><span className="font-semibold">Bill No:</span> {viewingPurchase.orderNumber}</div>
                  <div><span className="font-semibold">Date:</span> {formatDate(viewingPurchase.orderDate)}</div>
                  <div><span className="font-semibold">Supplier:</span> {viewingPurchase.supplierName}</div>
                  <div className="flex items-center gap-2"><span className="font-semibold">Chicken type:</span> <BirdTypeBadge value={viewingPurchase.birdType} /></div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Payment Status:</span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${paymentStatusClass(viewingPurchase.purchasePaymentStatus)}`}>
                      {viewingPurchase.purchasePaymentStatus || "pending"}
                    </span>
                  </div>
                  {viewingPurchase.farmerMobile && <div><span className="font-semibold">Mobile:</span> {viewingPurchase.farmerMobile}</div>}
                  {viewingPurchase.farmLocation && <div className="col-span-2"><span className="font-semibold">Location:</span> {viewingPurchase.farmLocation}</div>}
                  {(viewingPurchase as any).branch && <div><span className="font-semibold">Branch:</span> {(viewingPurchase as any).branch}</div>}
                  {viewingPurchase.invoiceAttachment && (
                    <div className="col-span-2">
                      <a href={attachmentHref(viewingPurchase.invoiceAttachment)} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                        View attached bill
                      </a>
                    </div>
                  )}
                </div>
                {viewingPurchase.purchaseMode === "bulk" && (
                  <div className="text-xs space-y-1 border rounded p-2 bg-indigo-50">
                    <div><span className="font-semibold">Type:</span> Bulk lot</div>
                    <div><span className="font-semibold">Total kg:</span> {Number(viewingPurchase.totalWeight || 0).toFixed(2)}</div>
                    <div><span className="font-semibold">Birds:</span> {viewingPurchase.totalBirds ?? "—"}</div>
                    <div><span className="font-semibold">Remaining kg:</span> {viewingPurchase.remainingWeight != null ? Number(viewingPurchase.remainingWeight).toFixed(2) : "—"}</div>
                    <div><span className="font-semibold">Remaining birds:</span> {viewingPurchase.remainingBirds ?? "—"}</div>
                  </div>
                )}
                {viewingPurchase.cages && viewingPurchase.cages.length > 0 && (
                  <div>
                    <div className="flex flex-col gap-2 items-start sm:flex-row sm:items-center sm:justify-between mb-1">
                      <span className="text-xs font-semibold">Cage Details</span>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700">Pending: {viewingPurchase.cages.filter(c => !c.status || c.status === "pending").length}</span>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">On Vehicle: {viewingPurchase.cages.filter(c => c.status === "on_vehicle").length}</span>
                        <span className="px-2 py-0.5 rounded bg-green-100 text-green-700">Sold: {viewingPurchase.cages.filter(c => c.status === "sold").length}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700">In Godown: {viewingPurchase.cages.filter(c => c.status === "in_godown").length}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Godown Sold: {viewingPurchase.cages.filter(c => c.status === "godown_sold").length}</span>
                      </div>
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead><tr className="bg-gray-100">
                        <th className="border px-2 py-1">S.N.</th>
                        <th className="border px-2 py-1">Cage ID</th>
                        <th className="border px-2 py-1">Birds</th>
                        <th className="border px-2 py-1">Weight (Kg)</th>
                        <th className="border px-2 py-1">Status</th>
                      </tr></thead>
                      <tbody>{viewingPurchase.cages.map((c, i) => (
                        <tr key={i} className={c.status === "sold" || c.status === "godown_sold" ? "bg-green-50" : c.status === "in_godown" ? "bg-blue-50" : c.status === "on_vehicle" ? "bg-amber-50" : ""}>
                          <td className="border px-2 py-1 text-center">{i + 1}</td>
                          <td className="border px-2 py-1 font-medium">{c.cageId || "-"}</td>
                          <td className="border px-2 py-1 text-right">{c.numberOfBirds}</td>
                          <td className="border px-2 py-1 text-right">{Number((c as any).purchaseWeight || c.cageWeight || 0).toFixed(2)}</td>
                          <td className="border px-2 py-1 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${cageStatusMeta(c.status).className}`}>{cageStatusMeta(c.status).label}</span>
                          </td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                <div className="border p-3 rounded text-xs space-y-1">
                  <div className="grid grid-cols-2 gap-2">
                    <div><span className="font-semibold">Total Weight:</span> {Number(viewingPurchase.totalWeight || 0).toFixed(2)} kg</div>
                    <div><span className="font-semibold">Rate/Kg:</span> ₹{Number(viewingPurchase.ratePerKg || 0).toFixed(2)}</div>
                    <div><span className="font-semibold">Bird Amount:</span> ₹{(Number(viewingPurchase.totalWeight || 0) * Number(viewingPurchase.ratePerKg || 0)).toFixed(2)}</div>
                    {Number(viewingPurchase.transportCharges) > 0 && <div><span className="font-semibold">Transport:</span> ₹{Number(viewingPurchase.transportCharges).toFixed(2)}</div>}
                    <div className="font-bold"><span className="font-semibold">Net Amount:</span> ₹{Number(viewingPurchase.netAmount || viewingPurchase.totalAmount || 0).toFixed(2)}</div>
                    <div><span className="font-semibold">Balance:</span> ₹{Number(viewingPurchase.balanceAmount || 0).toFixed(2)}</div>
                  </div>
                  {(viewingPurchase as any).payments && (viewingPurchase as any).payments.length > 0 && (
                    <div className="border-t pt-2 mt-2">
                      <div className="font-semibold mb-1">Payments:</div>
                      {(viewingPurchase as any).payments.map((p: any, i: number) => (
                        <div key={i} className="flex items-center gap-2">
                          <span>{p.paymentMode}: ₹{Number(p.amount).toFixed(2)}</span>
                          {p.isAdvance && (
                            <span className="text-xs font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">Advance</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </DashboardLayout>
  )
}

