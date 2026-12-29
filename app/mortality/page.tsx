"use client"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Plus, Edit2, Trash2, Printer, X, Eye, Bug, FileText, IndianRupee, Calendar, Search } from "lucide-react"
import { useDateFilter } from "@/contexts/date-filter-context"
import { mortalityApi, purchasesApi, godownApi, type PurchaseOrder, type PurchaseOrderCage } from "@/lib/api"
import { usePermissions } from "@/lib/permissions"
import { toast } from "sonner"
import { BIRD_TYPES, DEFAULT_BIRD_TYPE, birdTypeLabel, birdTypePrintBadge, birdTypeTone, normalizeBirdTypeUi } from "@/lib/bird-types"
import { BirdTypeBadge, BirdTypeOption } from "@/components/bird-type-badge"

interface Mortality {
  id: string
  recordNumber: string
  purchaseInvoiceNo: string
  purchaseDate: string
  farmerName: string
  farmLocation?: string
  cageIdNumber?: string
  totalBirdsPurchased: number
  numberOfBirdsDied: number
  weightOfDeadBirds?: number
  ratePerKg?: number
  amount?: number
  cause: string
  notes?: string
  source?: 'godown' | 'travel_sales'
  birdType?: string
  purchaseOrder?: { orderNumber?: string; birdType?: string; supplierName?: string }
  createdAt?: string
  updatedAt?: string
}

const mortalityBirdType = (record?: { birdType?: string; purchaseOrder?: { birdType?: string } } | null) =>
  normalizeBirdTypeUi(record?.birdType || record?.purchaseOrder?.birdType)

export default function MortalityPage() {
  const router = useRouter()
  const { canCreate, canUpdate, canDelete } = usePermissions()
  const [mortalities, setMortalities] = useState<Mortality[]>([])
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([])
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [showDialog, setShowDialog] = useState(false)
  const [showViewDialog, setShowViewDialog] = useState(false)
  const [viewingMortality, setViewingMortality] = useState<Mortality | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [dateRangeStart, setDateRangeStart] = useState<Date | undefined>(undefined)
  const [dateRangeEnd, setDateRangeEnd] = useState<Date | undefined>(undefined)
  const [searchQuery, setSearchQuery] = useState("")
  const [godownStock, setGodownStock] = useState<number | null>(null)
  const [godownByType, setGodownByType] = useState<{ birdType: string; birds: number }[]>([])
  const [travelCages, setTravelCages] = useState<PurchaseOrderCage[]>([])
  const [formData, setFormData] = useState<{
    purchaseInvoiceNo: string
    purchaseDate: string
    farmerName: string
    farmLocation: string
    cageIdNumber: string
    totalBirdsPurchased: string
    numberOfBirdsDied: string
    weightOfDeadBirds: string
    ratePerKg: string
    amount: string
    cause: string
    notes: string
    source: 'godown' | 'travel_sales' | ''
    birdType: string
  }>({
    purchaseInvoiceNo: "",
    purchaseDate: new Date().toISOString().split("T")[0],
    farmerName: "",
    farmLocation: "",
    cageIdNumber: "",
    totalBirdsPurchased: "",
    numberOfBirdsDied: "",
    weightOfDeadBirds: "",
    ratePerKg: "",
    amount: "",
    cause: "",
    notes: "",
    source: "",
    birdType: "",
  })
  const { startDate, endDate } = useDateFilter()

  // Fetch data from API
  useEffect(() => {
    setMounted(true)
    fetchMortalities()
    fetchPurchases()
    fetchGodownStock()
  }, [])

  const fetchMortalities = async () => {
    try {
      setLoading(true)
      const data = await mortalityApi.getAll()
      setMortalities(data)
    } catch (error: any) {
      console.error("Error fetching mortalities:", error)
      toast.error(error.message || "Failed to fetch mortality records")
    } finally {
      setLoading(false)
    }
  }

  const fetchPurchases = async () => {
    try {
      const response = await purchasesApi.getAll({ limit: 1000 })
      const data = (response as any).data || response
      setPurchases(data)
    } catch (error) {
      console.error("Error fetching purchases:", error)
    }
  }

  const fetchGodownStock = async () => {
    try {
      const summary = await godownApi.getSummary()
      setGodownStock(Number(summary?.currentStock) || 0)
      setGodownByType(Array.isArray(summary?.byType) ? summary.byType : [])
    } catch (error) {
      console.error("Error fetching godown stock:", error)
      setGodownStock(null)
    }
  }

  const [selectedPurchaseFull, setSelectedPurchaseFull] = useState<PurchaseOrder | null>(null)

  const TRAVEL_CAGE_STATUSES = ["pending", "on_vehicle"] as const

  const travelCageOptions = useMemo(() => {
    const selectedLabel = (formData.cageIdNumber || "").trim().toLowerCase()
    return travelCages.filter((cage) => {
      const label = (cage.cageId || "").trim()
      if (!label) return false
      const status = cage.status || "pending"
      const isTravelStatus = TRAVEL_CAGE_STATUSES.includes(status as (typeof TRAVEL_CAGE_STATUSES)[number])
      const birds = Number(cage.numberOfBirds) || 0
      if (label.toLowerCase() === selectedLabel) return true
      return isTravelStatus && birds > 0
    })
  }, [travelCages, formData.cageIdNumber])

  const isBulkLot =
    selectedPurchaseFull?.purchaseMode === "bulk" ||
    formData.cageIdNumber === "BULK"

  const remainingLotKg = Number(selectedPurchaseFull?.remainingWeight ?? selectedPurchaseFull?.totalWeight ?? 0)
    + (editingId && isBulkLot
      ? Number(mortalities.find((m) => m.id === editingId)?.weightOfDeadBirds || 0)
      : 0)
  const remainingLotBirds = selectedPurchaseFull?.remainingBirds != null || selectedPurchaseFull?.totalBirds != null
    ? Number(selectedPurchaseFull?.remainingBirds ?? selectedPurchaseFull?.totalBirds ?? 0)
      + (editingId && isBulkLot
        ? Number(mortalities.find((m) => m.id === editingId)?.numberOfBirdsDied || 0)
        : 0)
    : null

  const selectedTravelCage = useMemo(
    () =>
      travelCages.find(
        (cage) => (cage.cageId || "").trim().toLowerCase() === (formData.cageIdNumber || "").trim().toLowerCase()
      ),
    [travelCages, formData.cageIdNumber]
  )

  const travelCageAvailableBirds = useMemo(() => {
    const current = Number(selectedTravelCage?.numberOfBirds) || 0
    const editingRecord = editingId ? mortalities.find((m) => m.id === editingId) : undefined
    const sameCage =
      editingRecord &&
      editingRecord.source !== "godown" &&
      (editingRecord.purchaseInvoiceNo || "").toLowerCase() === formData.purchaseInvoiceNo.toLowerCase() &&
      (editingRecord.cageIdNumber || "").trim().toLowerCase() === (formData.cageIdNumber || "").trim().toLowerCase()
    return current + (sameCage ? Number(editingRecord?.numberOfBirdsDied) || 0 : 0)
  }, [selectedTravelCage, editingId, mortalities, formData.purchaseInvoiceNo, formData.cageIdNumber])

  const loadTravelCages = async (invoiceNo: string) => {
    if (!invoiceNo) {
      setTravelCages([])
      return
    }
    try {
      const cages = await purchasesApi.getCagesByOrderNumber(invoiceNo)
      setTravelCages(Array.isArray(cages) ? cages : [])
    } catch {
      setTravelCages([])
    }
  }

  const calcAmount = (weight: string, rate: string) => {
    const w = parseFloat(weight) || 0
    const r = parseFloat(rate) || 0
    return w > 0 && r > 0 ? (w * r).toFixed(2) : ""
  }

  // Calculate total birds from cages
  const calculateTotalBirds = (purchase: PurchaseOrder): number => {
    if (!purchase.cages || purchase.cages.length === 0) return 0
    return purchase.cages.reduce((sum, cage) => sum + (cage.numberOfBirds || 0), 0)
  }

  // Auto-fill fields when Purchase Invoice No is selected
  const handlePurchaseInvoiceChange = async (invoiceNo: string) => {
    setSelectedPurchaseFull(null)
    const purchase = purchases.find(
      (p) => (p.orderNumber || "").toLowerCase() === invoiceNo.toLowerCase()
    )
    if (purchase) {
      // Fetch full order to get cages
      try {
        const full = await purchasesApi.getOne(purchase.id)
        setSelectedPurchaseFull(full)
        const isBulk = full.purchaseMode === "bulk"
        const totalBirds = isBulk
          ? Number(full.totalBirds || full.remainingBirds || 0)
          : full.cages
            ? full.cages.reduce((sum, cage) => sum + (cage.numberOfBirds || 0), 0)
            : calculateTotalBirds(purchase)
        const rate = full.ratePerKg != null ? String(full.ratePerKg) : ""
        setFormData(prev => ({
          ...prev,
          purchaseInvoiceNo: invoiceNo,
          purchaseDate: full.orderDate || new Date().toISOString().split("T")[0],
          farmerName: full.supplierName || "",
          farmLocation: full.farmLocation || "",
          cageIdNumber: isBulk ? "BULK" : "",
          totalBirdsPurchased: totalBirds.toString(),
          ratePerKg: rate,
          amount: calcAmount(prev.weightOfDeadBirds, rate),
          birdType: normalizeBirdTypeUi(full.birdType || purchase.birdType),
        }))
        if (isBulk) setTravelCages([])
        else await loadTravelCages(invoiceNo)
      } catch {
        const isBulk = purchase.purchaseMode === "bulk"
        const totalBirds = isBulk
          ? Number(purchase.totalBirds || purchase.remainingBirds || 0)
          : calculateTotalBirds(purchase)
        const rate = purchase.ratePerKg != null ? String(purchase.ratePerKg) : ""
        setFormData(prev => ({
          ...prev,
          purchaseInvoiceNo: invoiceNo,
          purchaseDate: purchase.orderDate || new Date().toISOString().split("T")[0],
          farmerName: purchase.supplierName || "",
          farmLocation: purchase.farmLocation || "",
          cageIdNumber: isBulk ? "BULK" : "",
          totalBirdsPurchased: totalBirds.toString(),
          ratePerKg: rate,
          amount: calcAmount(prev.weightOfDeadBirds, rate),
          birdType: normalizeBirdTypeUi(purchase.birdType),
        }))
        if (isBulk) setTravelCages([])
        else await loadTravelCages(invoiceNo)
      }
    } else {
      setFormData(prev => ({
        ...prev,
        purchaseInvoiceNo: invoiceNo,
        purchaseDate: new Date().toISOString().split("T")[0],
        farmerName: "",
        farmLocation: "",
        cageIdNumber: "",
        totalBirdsPurchased: "",
        ratePerKg: "",
        amount: "",
        birdType: "",
      }))
      setTravelCages([])
    }
  }

  const handleSave = async () => {
    if (!formData.source) {
      toast.error("Please select From Godown or From Travel Sales")
      return
    }
    if (!formData.purchaseDate) {
      toast.error("Please fill date")
      return
    }

    const died = Number.parseInt(formData.numberOfBirdsDied, 10) || 0
    const deadKg = parseFloat(formData.weightOfDeadBirds) || 0
    if (!isBulkLot && died <= 0) {
      toast.error("Number of birds died must be greater than 0")
      return
    }

    if (!formData.birdType) {
      toast.error("Chicken type is required")
      return
    }

    if (formData.source === "godown") {
      const editingRecord = editingId ? mortalities.find((m) => m.id === editingId) : undefined
      const creditBack =
        editingRecord?.source === "godown" && mortalityBirdType(editingRecord) === formData.birdType
          ? Number(editingRecord.numberOfBirdsDied) || 0
          : 0
      const typed = godownByType.find((row) => normalizeBirdTypeUi(row.birdType) === formData.birdType)
      const available = Math.max(0, (typed ? Number(typed.birds) || 0 : (godownStock ?? 0)) + creditBack)
      if (available <= 0) {
        toast.error(`Cannot record godown mortality. ${birdTypeLabel(formData.birdType)} stock in godown is 0.`)
        return
      }
      if (died > available) {
        toast.error(`Cannot record ${died} birds died. Only ${available} ${birdTypeLabel(formData.birdType)} birds available in godown.`)
        return
      }
    }

    if (formData.source === "travel_sales") {
      if (!formData.purchaseInvoiceNo) {
        toast.error("Please select Purchase Bill No")
        return
      }
      if (isBulkLot) {
        if (!(deadKg > 0)) {
          toast.error("Enter dead weight in kg for this bulk lot")
          return
        }
        if (deadKg > remainingLotKg + 0.001) {
          toast.error(`Dead weight exceeds remaining ${remainingLotKg.toFixed(2)} kg`)
          return
        }
        if (remainingLotBirds != null && died > remainingLotBirds) {
          toast.error(`Cannot record ${died} birds died. Bulk lot has only ${remainingLotBirds} birds remaining.`)
          return
        }
      } else {
        if (!formData.cageIdNumber) {
          toast.error("Please select Cage No")
          return
        }
        if (travelCageAvailableBirds <= 0) {
          toast.error(`Cage ${formData.cageIdNumber} has 0 birds. Cannot record travel sales mortality.`)
          return
        }
        if (died > travelCageAvailableBirds) {
          toast.error(`Cannot record ${died} birds died. Cage ${formData.cageIdNumber} has only ${travelCageAvailableBirds} birds.`)
          return
        }
      }
    }

    try {
      setLoading(true)
      const weight = parseFloat(formData.weightOfDeadBirds) || undefined
      const rate = parseFloat(formData.ratePerKg) || undefined
      const amount = weight && rate ? weight * rate : undefined
      const isTravel = formData.source === "travel_sales"
      const mortalityData = {
        purchaseInvoiceNo: isTravel ? formData.purchaseInvoiceNo : (formData.purchaseInvoiceNo || "N/A"),
        purchaseDate: formData.purchaseDate,
        farmerName: isTravel ? (formData.farmerName || "N/A") : "N/A",
        farmLocation: isTravel ? formData.farmLocation || undefined : undefined,
        cageIdNumber: isTravel ? (isBulkLot ? "BULK" : formData.cageIdNumber) : undefined,
        totalBirdsPurchased: isTravel ? (Number.parseInt(formData.totalBirdsPurchased, 10) || (isBulkLot ? remainingLotBirds || 0 : travelCageAvailableBirds) || 0) : 0,
        numberOfBirdsDied: died,
        weightOfDeadBirds: weight,
        ratePerKg: rate,
        amount,
        cause: formData.cause || "",
        notes: formData.notes || "",
        source: formData.source as 'godown' | 'travel_sales',
        birdType: formData.birdType,
      }

      if (editingId) {
        await mortalityApi.update(editingId, mortalityData)
        toast.success("Mortality record updated successfully")
      } else {
        await mortalityApi.create(mortalityData)
        toast.success("Mortality record created successfully")
      }

      await fetchMortalities()
      await fetchPurchases()
      await fetchGodownStock()
      resetForm()
      setShowDialog(false)
    } catch (error: any) {
      console.error("Error saving mortality:", error)
      toast.error(error.message || "Failed to save mortality record")
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({
      purchaseInvoiceNo: "",
      purchaseDate: new Date().toISOString().split("T")[0],
      farmerName: "",
      farmLocation: "",
      cageIdNumber: "",
      totalBirdsPurchased: "",
      numberOfBirdsDied: "",
      weightOfDeadBirds: "",
      ratePerKg: "",
      amount: "",
      cause: "",
      notes: "",
      source: "",
      birdType: "",
    })
    setSelectedPurchaseFull(null)
    setTravelCages([])
    setEditingId(null)
  }

  const handleEdit = (mortality: Mortality) => {
    setEditingId(mortality.id)
    const weight = mortality.weightOfDeadBirds?.toString() || ""
    const rate = mortality.ratePerKg?.toString() || ""
    setFormData({
      purchaseInvoiceNo: mortality.purchaseInvoiceNo || "",
      purchaseDate: mortality.purchaseDate || new Date().toISOString().split("T")[0],
      farmerName: mortality.farmerName || "",
      farmLocation: mortality.farmLocation || "",
      cageIdNumber: mortality.cageIdNumber || "",
      totalBirdsPurchased: mortality.totalBirdsPurchased?.toString() || "",
      numberOfBirdsDied: mortality.numberOfBirdsDied?.toString() || "",
      weightOfDeadBirds: weight,
      ratePerKg: rate,
      amount: mortality.amount?.toString() || calcAmount(weight, rate),
      cause: mortality.cause || "",
      notes: mortality.notes || "",
      source: mortality.source === 'godown' ? 'godown' : 'travel_sales',
      birdType: mortalityBirdType(mortality),
    })
    setShowDialog(true)
    fetchGodownStock()
    // Load purchase cages for cage ID dropdown when editing
    if (mortality.purchaseInvoiceNo) {
      const purchase = purchases.find(
        (p) => (p.orderNumber || "").toLowerCase() === mortality.purchaseInvoiceNo.toLowerCase()
      )
      if (purchase) {
        purchasesApi.getOne(purchase.id).then((full) => {
          setSelectedPurchaseFull(full)
          if (full.purchaseMode === "bulk" || (mortality.cageIdNumber || "").toUpperCase() === "BULK") {
            setTravelCages([])
          }
        }).catch(() => {})
      }
      if ((mortality.cageIdNumber || "").toUpperCase() !== "BULK") {
        loadTravelCages(mortality.purchaseInvoiceNo)
      } else {
        setTravelCages([])
      }
    } else {
      setTravelCages([])
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this mortality record?")) return

    try {
      setLoading(true)
      await mortalityApi.delete(id)
      toast.success("Mortality record deleted successfully")
      await fetchMortalities()
      await fetchGodownStock()
    } catch (error: any) {
      console.error("Error deleting mortality:", error)
      toast.error(error.message || "Failed to delete mortality record")
    } finally {
      setLoading(false)
    }
  }

  const handleView = (mortality: Mortality) => {
    setViewingMortality(mortality)
    setShowViewDialog(true)
  }

  // Filter mortalities based on date range and search
  const filteredMortalities = useMemo(() => {
    let filtered = mortalities

    // Apply date range filter
    if (dateRangeStart && dateRangeEnd) {
      const start = new Date(dateRangeStart)
      const end = new Date(dateRangeEnd)
      start.setHours(0, 0, 0, 0)
      end.setHours(23, 59, 59, 999)

      filtered = filtered.filter((mortality) => {
        const mortalityDate = new Date(mortality.purchaseDate || "")
        mortalityDate.setHours(0, 0, 0, 0)
        return mortalityDate >= start && mortalityDate <= end
      })
    }

    // Apply global date filter if set
    if (startDate && endDate) {
      const start = new Date(startDate)
      const end = new Date(endDate)
      start.setHours(0, 0, 0, 0)
      end.setHours(23, 59, 59, 999)

      filtered = filtered.filter((mortality) => {
        const mortalityDate = new Date(mortality.purchaseDate || "")
        mortalityDate.setHours(0, 0, 0, 0)
        return mortalityDate >= start && mortalityDate <= end
      })
    }

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim()
      filtered = filtered.filter(
        (mortality) =>
          (mortality.purchaseInvoiceNo || "").toLowerCase().includes(query) ||
          (mortality.farmerName || "").toLowerCase().includes(query) ||
          birdTypeLabel(mortalityBirdType(mortality)).toLowerCase().includes(query),
      )
    }

    return filtered
  }, [mortalities, dateRangeStart, dateRangeEnd, startDate, endDate, searchQuery])

  const handleDateRangeChange = (start: Date | undefined, end: Date | undefined) => {
    setDateRangeStart(start)
    setDateRangeEnd(end)
  }

  const handleDownloadPDF = () => {
    const filtered = filteredMortalities
    
    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Mortality Report</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            h1 { text-align: center; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; font-weight: bold; }
            .header { margin-bottom: 20px; }
            .date-range { margin-bottom: 10px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Mortality List Report</h1>
            ${dateRangeStart && dateRangeEnd ? `<div class="date-range"><strong>Date Range:</strong> ${dateRangeStart.toLocaleDateString('en-GB')} - ${dateRangeEnd.toLocaleDateString('en-GB')}</div>` : ''}
            <div><strong>Total Records:</strong> ${filtered.length}</div>
            <div><strong>Generated:</strong> ${new Date().toLocaleString('en-GB')}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Purchase Date</th>
                <th>From</th>
                <th>Number of Birds Died</th>
                <th>Cause of Death</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(mortality => `
                <tr>
                  <td>${mortality.purchaseDate || "N/A"}</td>
                  <td>${mortality.source === 'godown' ? 'From Godown' : 'From Travel Sales'}</td>
                  <td>${(mortality.numberOfBirdsDied || 0).toLocaleString()}</td>
                  <td>${mortality.cause || "N/A"}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </body>
      </html>
    `

    const blob = new Blob([printContent], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `mortality-report-${new Date().toISOString().split('T')[0]}.html`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handlePrintReport = () => {
    const filtered = filteredMortalities
    
    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Mortality Report</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            h1 { text-align: center; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; font-weight: bold; }
            .header { margin-bottom: 20px; }
            .date-range { margin-bottom: 10px; }
            @media print {
              body { margin: 0; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Mortality List Report</h1>
            ${dateRangeStart && dateRangeEnd ? `<div class="date-range"><strong>Date Range:</strong> ${dateRangeStart.toLocaleDateString('en-GB')} - ${dateRangeEnd.toLocaleDateString('en-GB')}</div>` : ''}
            <div><strong>Total Records:</strong> ${filtered.length}</div>
            <div><strong>Generated:</strong> ${new Date().toLocaleString('en-GB')}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Purchase Bill No.</th>
                <th>Purchase Date</th>
                <th>From</th>
                <th>Chicken Type</th>
                <th>Farmer Name</th>
                <th>Farm Location</th>
                <th>Cage ID Number</th>
                <th>Number of Birds Died</th>
                <th>Cause of Death</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(mortality => `
                <tr>
                  <td>${mortality.purchaseInvoiceNo || "N/A"}</td>
                  <td>${mortality.purchaseDate || "N/A"}</td>
                  <td>${mortality.source === 'godown' ? 'From Godown' : 'From Travel Sales'}</td>
                  <td>${birdTypePrintBadge(mortalityBirdType(mortality))}</td>
                  <td>${mortality.farmerName || "N/A"}</td>
                  <td>${mortality.farmLocation || "N/A"}</td>
                  <td>${(mortality.cageIdNumber || "").toUpperCase() === "BULK" ? "—" : (mortality.cageIdNumber || "N/A")}</td>
                  <td>${(mortality.numberOfBirdsDied || 0).toLocaleString()}</td>
                  <td>${mortality.cause || "N/A"}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </body>
      </html>
    `

    const printWindow = window.open('', '_blank')
    if (printWindow) {
      printWindow.document.write(printContent)
      printWindow.document.close()
      printWindow.onload = () => {
        printWindow.print()
      }
    }
  }

  const totalMortalityBirds = filteredMortalities.reduce((sum, m) => sum + (m.numberOfBirdsDied || 0), 0)
  const totalRecords = filteredMortalities.length
  
  // Total Value = saved amount, or weight × ratePerKg
  const totalValue = useMemo(() => {
    return filteredMortalities.reduce((sum, m) => {
      if (m.amount != null && Number(m.amount) > 0) {
        return sum + Number(m.amount)
      }
      const weight = Number(m.weightOfDeadBirds) || 0
      const rate = Number(m.ratePerKg) || 0
      if (weight > 0 && rate > 0) {
        return sum + weight * rate
      }
      return sum
    }, 0)
  }, [filteredMortalities])

  if (!mounted) return null

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">Mortality Tracking</h1>
            <p className="text-muted-foreground">Record and manage bird mortality</p>
          </div>
          <Dialog open={showDialog} onOpenChange={setShowDialog}>
            {canCreate("mortality") && (
            <DialogTrigger asChild>
              <Button onClick={() => { resetForm(); fetchGodownStock(); }} className="shrink-0 self-start sm:self-auto">
                <Plus className="mr-0" size={20} />
                Add New Mortality
              </Button>
            </DialogTrigger>
            )}
            <DialogContent className="max-sm:max-w-[calc(100%-2rem)] sm:max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingId ? "Edit Mortality Record" : "Add New Mortality"}</DialogTitle>
                <DialogDescription>Enter mortality details</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>From <span className="text-red-500">*</span></Label>
                  <Select
                    value={formData.source || undefined}
                    onValueChange={(value) => {
                      const source = value as 'godown' | 'travel_sales'
                      setFormData({
                        ...formData,
                        source,
                        ...(source === 'godown'
                          ? { purchaseInvoiceNo: "", cageIdNumber: "", farmerName: "", farmLocation: "", totalBirdsPurchased: "", birdType: "" }
                          : { birdType: "" }),
                      })
                      if (source === 'godown') setTravelCages([])
                    }}
                    disabled={loading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="godown">From Godown</SelectItem>
                      <SelectItem value="travel_sales">From Travel Sales</SelectItem>
                    </SelectContent>
                  </Select>
                  {formData.source === "godown" && (
                    <p className={`text-xs ${(godownStock ?? 0) <= 0 ? "text-red-600" : "text-muted-foreground"}`}>
                      {(godownStock ?? 0) <= 0
                        ? "Godown has 0 birds. Mortality from godown cannot be created."
                        : `Available in godown: ${
                            (godownStock ?? 0) +
                            (editingId && mortalities.find((m) => m.id === editingId)?.source === "godown"
                              ? Number(mortalities.find((m) => m.id === editingId)?.numberOfBirdsDied) || 0
                              : 0)
                          } birds`}
                    </p>
                  )}
                </div>
                {(formData.source === "godown" || formData.source === "travel_sales") && (
                  <div className="space-y-2">
                    <Label>Chicken type <span className="text-red-500">*</span></Label>
                    {formData.source === "travel_sales" ? (
                      <div className={`rounded-md border px-3 py-2 ${formData.birdType ? birdTypeTone(formData.birdType).panel : ""}`}>
                        {formData.birdType ? <BirdTypeBadge value={formData.birdType} /> : (
                          <span className="text-sm text-muted-foreground">Select purchase bill first</span>
                        )}
                        {formData.birdType ? <p className="text-xs text-muted-foreground mt-1">Bill se auto-filled</p> : null}
                      </div>
                    ) : (
                      <>
                        <Select
                          value={formData.birdType || undefined}
                          onValueChange={(value) => setFormData({ ...formData, birdType: value })}
                          disabled={loading}
                        >
                          <SelectTrigger className={formData.birdType ? birdTypeTone(formData.birdType).trigger : undefined}>
                            <SelectValue placeholder="Select chicken type" />
                          </SelectTrigger>
                          <SelectContent>
                            {BIRD_TYPES.map((type) => (
                              <SelectItem key={type.value} value={type.value}>
                                <BirdTypeOption value={type.value} />
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {formData.birdType ? (
                          <p className="text-xs text-muted-foreground">
                            Available {birdTypeLabel(formData.birdType)} in godown:{" "}
                            {Math.max(
                              0,
                              (godownByType.find((row) => normalizeBirdTypeUi(row.birdType) === formData.birdType)?.birds
                                ?? godownStock
                                ?? 0) +
                                (editingId &&
                                mortalities.find((m) => m.id === editingId)?.source === "godown" &&
                                mortalityBirdType(mortalities.find((m) => m.id === editingId)) === formData.birdType
                                  ? Number(mortalities.find((m) => m.id === editingId)?.numberOfBirdsDied) || 0
                                  : 0),
                            )}{" "}
                            birds
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>
                )}
                {formData.source === "travel_sales" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Purchase Bill No <span className="text-red-500">*</span></Label>
                      <Select
                        value={formData.purchaseInvoiceNo || undefined}
                        onValueChange={(value) => handlePurchaseInvoiceChange(value)}
                        disabled={loading}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select purchase bill" />
                        </SelectTrigger>
                        <SelectContent>
                          {purchases.map((purchase) => (
                            <SelectItem key={purchase.id} value={purchase.orderNumber}>
                              <span className="inline-flex items-center gap-2">
                                {purchase.orderNumber} {purchase.supplierName ? `- ${purchase.supplierName}` : ""}
                                {purchase.purchaseMode === "bulk" ? " (Bulk)" : ""}
                                <BirdTypeBadge value={purchase.birdType} />
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {isBulkLot ? (
                      <div className="space-y-2">
                        <Label>Bulk lot stock</Label>
                        <div className="rounded-md border bg-indigo-50 px-3 py-2 text-sm text-indigo-950">
                          Remaining: <strong>{remainingLotKg.toFixed(2)} kg</strong>
                          {remainingLotBirds != null ? <> · <strong>{remainingLotBirds}</strong> birds</> : null}
                        </div>
                      </div>
                    ) : (
                    <div className="space-y-2">
                      <Label>Cage No <span className="text-red-500">*</span></Label>
                      <Select
                        value={formData.cageIdNumber || undefined}
                        onValueChange={(value) => {
                          const cage = travelCages.find(
                            (c) => (c.cageId || "").trim().toLowerCase() === value.trim().toLowerCase()
                          )
                          setFormData({
                            ...formData,
                            cageIdNumber: value,
                            totalBirdsPurchased: String(Number(cage?.numberOfBirds) || 0),
                          })
                        }}
                        disabled={loading || !formData.purchaseInvoiceNo}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={formData.purchaseInvoiceNo ? "Select cage" : "Select bill first"} />
                        </SelectTrigger>
                        <SelectContent>
                          {travelCageOptions.map((cage) => (
                            <SelectItem key={`${cage.id || cage.cageId}`} value={cage.cageId!.trim()}>
                              {cage.cageId} ({Number(cage.numberOfBirds) || 0} birds
                              {cage.status ? `, ${cage.status.replace("_", " ")}` : ""})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {formData.cageIdNumber && (
                        <p className={`text-xs ${travelCageAvailableBirds <= 0 ? "text-red-600" : "text-muted-foreground"}`}>
                          Available in this cage: {travelCageAvailableBirds} birds
                        </p>
                      )}
                    </div>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Date <span className="text-red-500">*</span></Label>
                    <DatePicker
                      value={formData.purchaseDate}
                      onChange={(date) => setFormData({ ...formData, purchaseDate: date })}
                      disabled={loading}
                      todayOnly
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Number of Birds Died {isBulkLot ? <span className="text-muted-foreground">(optional)</span> : <span className="text-red-500">*</span>}</Label>
                    <Input
                      type="number"
                      value={formData.numberOfBirdsDied}
                      onChange={(e) => setFormData({ ...formData, numberOfBirdsDied: e.target.value })}
                      placeholder="0"
                      onWheel={(e) => e.currentTarget.blur()}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Total Weight of Dead Birds (kg) {isBulkLot ? <span className="text-red-500">*</span> : null}</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.weightOfDeadBirds}
                      onChange={(e) => {
                        const weight = e.target.value
                        setFormData({
                          ...formData,
                          weightOfDeadBirds: weight,
                          amount: calcAmount(weight, formData.ratePerKg),
                        })
                      }}
                      placeholder="0.00"
                      onWheel={(e) => e.currentTarget.blur()}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Rate per Kg (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.ratePerKg}
                      onChange={(e) => {
                        const rate = e.target.value
                        setFormData({
                          ...formData,
                          ratePerKg: rate,
                          amount: calcAmount(formData.weightOfDeadBirds, rate),
                        })
                      }}
                      placeholder="0.00"
                      onWheel={(e) => e.currentTarget.blur()}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Amount (₹)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    readOnly
                    className="bg-muted"
                    placeholder="Auto (weight × rate)"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Cause of Death</Label>
                  <Input
                    value={formData.cause}
                    onChange={(e) => setFormData({ ...formData, cause: e.target.value })}
                    placeholder="Cause of death"
                    onWheel={(e) => e.currentTarget.blur()}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Additional notes"
                    rows={3}
                  />
                </div>

                <Button onClick={handleSave} className="w-full" disabled={loading}>
                  {loading ? "Saving..." : editingId ? "Update" : "Add"} Mortality
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Mortality Birds (Qty)</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                <Bug size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold text-red-600 whitespace-nowrap sm:text-2xl">{totalMortalityBirds}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Mortality Records</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FileText size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold whitespace-nowrap sm:text-2xl">{totalRecords}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Value (₹)</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400">
                <IndianRupee size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold whitespace-nowrap sm:text-2xl">₹{totalValue.toFixed(2)}</div>
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-2xl p-4 print:hidden">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div className="relative md:w-[320px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
              <Input
                placeholder="Search by invoice or farmer name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 rounded-full pl-9"
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
                >
                  <X size={14} />
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Calendar size={12} /> From
              </label>
              <Input type="date" className="w-full sm:w-[160px] h-10 rounded-full" value={dateRangeStart ? `${dateRangeStart.getFullYear()}-${String(dateRangeStart.getMonth() + 1).padStart(2, "0")}-${String(dateRangeStart.getDate()).padStart(2, "0")}` : ""} onChange={(e) => { const v = e.target.value; if (v) { const [y, m, d] = v.split("-").map(Number); handleDateRangeChange(new Date(y, m - 1, d), dateRangeEnd) } else { handleDateRangeChange(undefined, dateRangeEnd) } }} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Calendar size={12} /> To
              </label>
              <Input type="date" className="w-full sm:w-[160px] h-10 rounded-full" value={dateRangeEnd ? `${dateRangeEnd.getFullYear()}-${String(dateRangeEnd.getMonth() + 1).padStart(2, "0")}-${String(dateRangeEnd.getDate()).padStart(2, "0")}` : ""} onChange={(e) => { const v = e.target.value; if (v) { const [y, m, d] = v.split("-").map(Number); handleDateRangeChange(dateRangeStart, new Date(y, m - 1, d)) } else { handleDateRangeChange(dateRangeStart, undefined) } }} />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrintReport}
              className="rounded-full h-10"
            >
              <Printer className="mr-1" size={16} />
              Print Report
            </Button>
          </div>
        </Card>

        <Card>
          <CardContent>
            <div className="overflow-x-auto">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-bold">Purchase Date</TableHead>
                    <TableHead className="font-bold">From</TableHead>
                    <TableHead className="font-bold">Chicken Type</TableHead>
                    <TableHead className="font-bold">Number of Birds Died</TableHead>
                    <TableHead className="font-bold">Weight (kg)</TableHead>
                    <TableHead className="font-bold">Rate/Kg</TableHead>
                    <TableHead className="font-bold">Amount (₹)</TableHead>
                    <TableHead className="font-bold">Cause of Death</TableHead>
                    <TableHead className="font-bold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={12} className="text-center text-muted-foreground py-8">
                        Loading...
                      </TableCell>
                    </TableRow>
                  ) : filteredMortalities.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={12} className="text-center text-muted-foreground py-8">
                        {searchQuery || (dateRangeStart && dateRangeEnd) ? "No mortality records found matching your filters." : "No mortality records found. Click \"Add New Mortality\" to get started."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMortalities.map((mortality) => (
                      <TableRow 
                        key={mortality.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => handleView(mortality)}
                      >
                        <TableCell>{mortality.purchaseDate || "N/A"}</TableCell>
                        <TableCell>
                          {mortality.source === 'godown' ? 'From Godown' : 'From Travel Sales'}
                          {(mortality.cageIdNumber || "").toUpperCase() === "BULK" && (
                            <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-800">Bulk</span>
                          )}
                        </TableCell>
                        <TableCell><BirdTypeBadge value={mortalityBirdType(mortality)} /></TableCell>
                        <TableCell>{mortality.numberOfBirdsDied || 0}</TableCell>
                        <TableCell>{mortality.weightOfDeadBirds != null ? Number(mortality.weightOfDeadBirds).toFixed(2) : "—"}</TableCell>
                        <TableCell>{mortality.ratePerKg != null ? `₹${Number(mortality.ratePerKg).toFixed(2)}` : "—"}</TableCell>
                        <TableCell>
                          {mortality.amount != null
                            ? `₹${Number(mortality.amount).toFixed(2)}`
                            : mortality.weightOfDeadBirds && mortality.ratePerKg
                              ? `₹${(Number(mortality.weightOfDeadBirds) * Number(mortality.ratePerKg)).toFixed(2)}`
                              : "—"}
                        </TableCell>
                        <TableCell>{mortality.cause || "N/A"}</TableCell>
                        <TableCell className="text-right flex justify-end gap-1 sm:gap-2" onClick={(e) => e.stopPropagation()}>
                          <Button variant="outline" size="icon" title="View" onClick={() => handleView(mortality)}>
                            <Eye size={16} />
                          </Button>
                          {canUpdate('mortality') && (
                            <Button variant="outline" size="icon" title="Edit" onClick={() => handleEdit(mortality)}>
                              <Edit2 size={16} />
                            </Button>
                          )}
                          {canDelete('mortality') && (
                            <Button variant="outline" size="icon" title="Delete" onClick={() => handleDelete(mortality.id)}>
                              <Trash2 size={16} />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* View Dialog */}
        <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
          <DialogContent className="max-sm:max-w-[calc(100%-2rem)] sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Mortality Record Details</DialogTitle>
              <DialogDescription>View complete mortality record information</DialogDescription>
            </DialogHeader>
            {viewingMortality && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Record Number</Label>
                    <div className="text-sm font-medium">{viewingMortality.recordNumber}</div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Purchase Date</Label>
                    <div className="text-sm font-medium">{viewingMortality.purchaseDate || "N/A"}</div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">From</Label>
                    <div className="text-sm font-medium">{viewingMortality.source === 'godown' ? 'From Godown' : 'From Travel Sales'}</div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Chicken Type</Label>
                    <div className="text-sm font-medium"><BirdTypeBadge value={mortalityBirdType(viewingMortality)} /></div>
                  </div>
                  {viewingMortality.source !== 'godown' && (
                    <>
                      <div className="space-y-2">
                        <Label className="text-muted-foreground">Purchase Bill No</Label>
                        <div className="text-sm font-medium">{viewingMortality.purchaseInvoiceNo || "N/A"}</div>
                      </div>
                      {(viewingMortality.cageIdNumber || "").toUpperCase() !== "BULK" && (
                      <div className="space-y-2">
                        <Label className="text-muted-foreground">Cage No</Label>
                        <div className="text-sm font-medium">{viewingMortality.cageIdNumber || "N/A"}</div>
                      </div>
                      )}
                      {(viewingMortality.cageIdNumber || "").toUpperCase() === "BULK" && (
                      <div className="space-y-2">
                        <Label className="text-muted-foreground">Lot</Label>
                        <div className="text-sm font-medium">Bulk</div>
                      </div>
                      )}
                    </>
                  )}
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Number of Birds Died</Label>
                    <div className="text-sm font-medium">{viewingMortality.numberOfBirdsDied || 0}</div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Weight of Dead Birds (kg)</Label>
                    <div className="text-sm font-medium">
                      {viewingMortality.weightOfDeadBirds != null ? Number(viewingMortality.weightOfDeadBirds).toFixed(2) : "N/A"}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Rate per Kg (₹)</Label>
                    <div className="text-sm font-medium">
                      {viewingMortality.ratePerKg != null ? `₹${Number(viewingMortality.ratePerKg).toFixed(2)}` : "N/A"}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Amount (₹)</Label>
                    <div className="text-sm font-medium">
                      {viewingMortality.amount != null
                        ? `₹${Number(viewingMortality.amount).toFixed(2)}`
                        : viewingMortality.weightOfDeadBirds && viewingMortality.ratePerKg
                          ? `₹${(Number(viewingMortality.weightOfDeadBirds) * Number(viewingMortality.ratePerKg)).toFixed(2)}`
                          : "N/A"}
                    </div>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-muted-foreground">Cause of Death</Label>
                    <div className="text-sm font-medium">{viewingMortality.cause || "N/A"}</div>
                  </div>
                  {viewingMortality.notes && (
                    <div className="space-y-2 md:col-span-2">
                      <Label className="text-muted-foreground">Notes</Label>
                      <div className="text-sm font-medium">{viewingMortality.notes}</div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  )
}
