"use client"

import { useState, useEffect, useMemo } from "react"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DatePicker } from "@/components/ui/date-picker"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Plus, Edit2, Trash2, CheckCircle, XCircle, Clock, Package, AlertTriangle, RotateCcw, CheckCircle2, PackageCheck, Bird, IndianRupee, Calendar, Search, Eye } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { birdReturnsApi, salesApi, godownApi, type BirdReturn, type CreateBirdReturnDto } from "@/lib/api"
import { toast } from "sonner"
import { usePermissions } from "@/lib/permissions"
import { BIRD_TYPES, DEFAULT_BIRD_TYPE, birdTypeTone } from "@/lib/bird-types"
import { BirdTypeBadge, BirdTypeOption } from "@/components/bird-type-badge"

export default function BirdReturnsPage() {
  const { canCreate } = usePermissions()
  const [returns, setReturns] = useState<BirdReturn[]>([])
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [showDialog, setShowDialog] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingReturn, setViewingReturn] = useState<BirdReturn | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [dateRangeStart, setDateRangeStart] = useState<Date | undefined>(undefined)
  const [dateRangeEnd, setDateRangeEnd] = useState<Date | undefined>(undefined)
  const [salesList, setSalesList] = useState<Array<{ id: string; invoiceNumber: string; saleDate: string; customerName: string; birdType?: string }>>([])
  const [chickenType, setChickenType] = useState("")
  const [listChickenType, setListChickenType] = useState("all")
  const [saleUnitPrice, setSaleUnitPrice] = useState<number>(0)
  
  const [formData, setFormData] = useState<CreateBirdReturnDto>({
    returnDate: new Date().toISOString().split("T")[0],
    saleId: "",
    customerName: "",
    retailerId: "",
    numberOfBirdsReturned: 0,
    weightReturned: "",
    returnReason: "sick",
    reasonDescription: "",
    refundAmount: "",
    adjustmentAmount: "",
    status: "pending",
    returnedToInventory: true,
    inventoryLocation: "Godown",
    notes: "",
  })

  const STANDARD_LOCATIONS = [
    "Godown A, Cage 1",
    "Godown A, Cage 2",
    "Godown A, Cage 3",
    "Godown A, Cage 4",
    "Godown A, Cage 5",
    "Godown B, Cage 1",
    "Godown B, Cage 2",
    "Godown B, Cage 3",
    "Godown B, Cage 4",
    "Godown B, Cage 5",
    "Main Warehouse",
    "Custom Location..."
  ]

  useEffect(() => {
    setMounted(true)
    fetchReturns()
    fetchSalesList()
  }, [])

  // Auto-calculate refund amount based on returned weight and sale unit price
  useEffect(() => {
    if (saleUnitPrice > 0 && formData.weightReturned) {
      const weight = parseFloat(formData.weightReturned) || 0
      const calculatedRefund = (weight * saleUnitPrice).toFixed(2)
      setFormData(prev => ({
        ...prev,
        refundAmount: calculatedRefund,
      }))
    }
  }, [formData.weightReturned, saleUnitPrice])

  const fetchSalesList = async () => {
    try {
      const res = await godownApi.sales.getAll()
      const rawSales = Array.isArray(res) ? res : res.data || []
      const mapped = rawSales.map((s: any) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber || s.saleNo || `Sale #${s.id}`,
        saleDate: s.saleDate,
        customerName: s.customerName,
        birdType: s.birdType || DEFAULT_BIRD_TYPE,
      }))
      setSalesList(mapped)
    } catch (error) {
      console.error("Failed to fetch sales list:", error)
    }
  }

  const fetchReturns = async () => {
    try {
      setLoading(true)
      const data = await birdReturnsApi.getAll()
      setReturns(Array.isArray(data) ? data : data.data || [])
    } catch (error: any) {
      console.error("Failed to fetch returns:", error)
      toast.error("Failed to load bird returns")
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({
      returnDate: new Date().toISOString().split("T")[0],
      saleId: "",
      customerName: "",
      retailerId: "",
      numberOfBirdsReturned: 0,
      weightReturned: "",
      returnReason: "sick",
      reasonDescription: "",
      refundAmount: "",
      adjustmentAmount: "",
      status: "pending",
      returnedToInventory: true,
      inventoryLocation: "Godown",
      notes: "",
    })
    setEditingId(null)
    setChickenType("")
  }

  const handleEdit = (birdReturn: BirdReturn) => {
    setFormData({
      returnDate: birdReturn.returnDate,
      saleId: birdReturn.saleId,
      customerName: birdReturn.customerName,
      retailerId: birdReturn.retailerId,
      numberOfBirdsReturned: birdReturn.numberOfBirdsReturned,
      weightReturned: birdReturn.weightReturned ? String(birdReturn.weightReturned) : "",
      returnReason: birdReturn.returnReason,
      reasonDescription: birdReturn.reasonDescription,
      refundAmount: String(birdReturn.refundAmount || ""),
      adjustmentAmount: String(birdReturn.adjustmentAmount || ""),
      status: birdReturn.status,
      returnedToInventory: birdReturn.returnedToInventory ?? true,
      inventoryLocation: birdReturn.inventoryLocation || "Godown",
      notes: birdReturn.notes,
    })
    setEditingId(birdReturn.id)
    setChickenType(salesList.find((s) => s.id === birdReturn.saleId)?.birdType || DEFAULT_BIRD_TYPE)
    setShowDialog(true)
  }

  const handleSave = async () => {
    if (!formData.saleId || !formData.customerName || formData.numberOfBirdsReturned <= 0) {
      toast.error("Please fill all required fields")
      return
    }

    try {
      setLoading(true)
      if (editingId) {
        await birdReturnsApi.update(editingId, formData)
        toast.success("Return updated successfully")
      } else {
        await birdReturnsApi.create(formData)
        toast.success("Return created successfully")
      }
      await fetchReturns()
      resetForm()
      setShowDialog(false)
    } catch (error: any) {
      console.error("Failed to save return:", error)
      toast.error(error.message || "Failed to save return")
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (id: string) => {
    if (!confirm("Approve this return?")) return
    try {
      setLoading(true)
      await birdReturnsApi.approve(id)
      toast.success("Return approved")
      await fetchReturns()
    } catch (error: any) {
      toast.error(error.message || "Failed to approve")
    } finally {
      setLoading(false)
    }
  }

  const handleReject = async (id: string) => {
    const reason = prompt("Enter rejection reason:")
    if (!reason) return
    try {
      setLoading(true)
      await birdReturnsApi.reject(id, reason)
      toast.success("Return rejected")
      await fetchReturns()
    } catch (error: any) {
      toast.error(error.message || "Failed to reject")
    } finally {
      setLoading(false)
    }
  }

  const handleProcess = async (id: string) => {
    if (!confirm("Process this return? This will update inventory and ledger.")) return
    try {
      setLoading(true)
      await birdReturnsApi.process(id)
      toast.success("Return processed successfully")
      await fetchReturns()
    } catch (error: any) {
      toast.error(error.message || "Failed to process")
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this return?")) return
    try {
      setLoading(true)
      await birdReturnsApi.delete(id)
      toast.success("Return deleted successfully")
      await fetchReturns()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    } finally {
      setLoading(false)
    }
  }

  const handleSaleChange = async (saleId: string) => {
    const saleBrief = salesList.find(s => s.id === saleId)
    if (!saleBrief) return

    setChickenType(saleBrief.birdType || DEFAULT_BIRD_TYPE)
    setFormData(prev => ({
      ...prev,
      saleId,
      customerName: saleBrief.customerName,
    }))

    try {
      setLoading(true)
      const fullSale = await godownApi.sales.getOne(saleId)
      if (fullSale) {
        const rate = Number(fullSale.ratePerKg || 0)
        setSaleUnitPrice(rate)
        setFormData(prev => ({
          ...prev,
          retailerId: fullSale.retailerId || "",
          customerName: fullSale.customerName,
        }))
        toast.success(`Loaded godown sale details! Rate: ₹${rate.toFixed(2)}/kg`)
      }
    } catch (error) {
      console.error("Failed to load full sale details:", error)
    } finally {
      setLoading(false)
    }
  }

  const filteredReturns = useMemo(() => {
    let filtered = returns

    if (searchQuery) {
      filtered = filtered.filter(r =>
        r.returnNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.sale?.invoiceNumber?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }

    if (listChickenType !== "all") {
      filtered = filtered.filter((r) => {
        const t = salesList.find((s) => s.id === r.saleId)?.birdType || DEFAULT_BIRD_TYPE
        return t === listChickenType
      })
    }

    if (statusFilter && statusFilter !== "all") {
      filtered = filtered.filter(r => r.status === statusFilter)
    }

    if (dateRangeStart && dateRangeEnd) {
      const start = new Date(dateRangeStart)
      const end = new Date(dateRangeEnd)
      start.setHours(0, 0, 0, 0)
      end.setHours(23, 59, 59, 999)

      filtered = filtered.filter(r => {
        const returnDate = new Date(r.returnDate)
        returnDate.setHours(0, 0, 0, 0)
        return returnDate >= start && returnDate <= end
      })
    }

    return filtered
  }, [returns, searchQuery, listChickenType, salesList, statusFilter, dateRangeStart, dateRangeEnd])

  const salesForType = useMemo(() => {
    if (!chickenType) return []
    return salesList.filter((s) => (s.birdType || DEFAULT_BIRD_TYPE) === chickenType)
  }, [salesList, chickenType])

  const stats = useMemo(() => {
    return {
      total: filteredReturns.length,
      pending: filteredReturns.filter(r => r.status === 'pending').length,
      approved: filteredReturns.filter(r => r.status === 'approved').length,
      processed: filteredReturns.filter(r => r.status === 'processed').length,
      totalBirds: filteredReturns.reduce((sum, r) => sum + r.numberOfBirdsReturned, 0),
      totalRefund: filteredReturns.reduce((sum, r) => sum + Number(r.refundAmount || 0), 0),
    }
  }, [filteredReturns])

  const getStatusBadge = (status: string) => {
    const badges = {
      pending: { icon: Clock, color: "bg-yellow-100 text-yellow-700", label: "Pending" },
      approved: { icon: CheckCircle, color: "bg-blue-100 text-blue-700", label: "Approved" },
      rejected: { icon: XCircle, color: "bg-red-100 text-red-700", label: "Rejected" },
      processed: { icon: Package, color: "bg-green-100 text-green-700", label: "Processed" },
    }
    const badge = badges[status as keyof typeof badges] || badges.pending
    const Icon = badge.icon
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        <Icon size={12} />
        {badge.label}
      </span>
    )
  }

  const getReasonLabel = (reason: string) => {
    const labels: Record<string, string> = {
      dead: "Dead",
      sick: "Sick",
      underweight: "Underweight",
      quality_issue: "Quality Issue",
      customer_request: "Customer Request",
      other: "Other",
    }
    return labels[reason] || reason
  }

  const returnWeightKg = (birdReturn: BirdReturn) => {
    const raw = birdReturn.weightReturned ?? (birdReturn as { weight_returned?: number | string }).weight_returned
    if (raw === null || raw === undefined || raw === "") return null
    const weight = Number(raw)
    return Number.isFinite(weight) ? weight : null
  }

  if (!mounted) return null

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Godown Bird Returns & Tracking</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">Manage returned birds and track refunds</p>
            </div>
          </div>
          <Dialog open={showDialog} onOpenChange={setShowDialog}>
            {canCreate("godown") && (
            <DialogTrigger asChild>
              <Button onClick={resetForm} className="shrink-0 self-start sm:self-auto">
                <Plus className="mr-0" size={20} />
                Record Return
              </Button>
            </DialogTrigger>
            )}
            <DialogContent className="max-sm:max-w-[calc(100%-2rem)] sm:max-w-xl lg:max-w-3xl max-h-[90vh] overflow-y-auto" aria-describedby="dialog-description">
              <DialogHeader>
                <DialogTitle>{editingId ? "Edit Return" : "Record Bird Return"}</DialogTitle>
                <p id="dialog-description" className="sr-only">
                  {editingId ? "Edit bird return details" : "Record a new bird return"}
                </p>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Return Date *</Label>
                    <DatePicker
                      value={formData.returnDate}
                      onChange={(date) => setFormData({ ...formData, returnDate: date })}
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Chicken type *</Label>
                    <Select
                      value={chickenType || "__none__"}
                      onValueChange={(v) => {
                        const next = v === "__none__" ? "" : v
                        setChickenType(next)
                        const current = salesList.find((s) => s.id === formData.saleId)
                        if (current && (current.birdType || DEFAULT_BIRD_TYPE) !== next) {
                          setFormData((f) => ({ ...f, saleId: "", customerName: "" }))
                        }
                      }}
                      disabled={loading || !!editingId}
                    >
                      <SelectTrigger className={chickenType ? birdTypeTone(chickenType).trigger : ""}>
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
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Sale Invoice *</Label>
                    <Select
                      value={formData.saleId}
                      onValueChange={handleSaleChange}
                      disabled={loading || !!editingId || !chickenType}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={chickenType ? "Select sale" : "Select chicken type first"} />
                      </SelectTrigger>
                      <SelectContent className="max-h-60 overflow-y-auto">
                        {salesForType.map(sale => (
                          <SelectItem key={sale.id} value={sale.id}>
                            {sale.invoiceNumber} - {sale.customerName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Customer Name *</Label>
                  <Input
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    disabled={loading}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Number of Birds Returned *</Label>
                    <Input
                      type="number"
                      min="1"
                      value={formData.numberOfBirdsReturned}
                      onChange={(e) => setFormData({ ...formData, numberOfBirdsReturned: parseInt(e.target.value) || 0 })}
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Weight Returned (kg)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.weightReturned}
                      onChange={(e) => setFormData({ ...formData, weightReturned: e.target.value })}
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Return Reason *</Label>
                  <Select
                    value={formData.returnReason}
                    onValueChange={(value: any) => setFormData({ ...formData, returnReason: value })}
                    disabled={loading}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {formData.returnReason === "dead" ? (
                        <SelectItem value="dead">Dead</SelectItem>
                      ) : null}
                      <SelectItem value="sick">Sick</SelectItem>
                      <SelectItem value="underweight">Underweight</SelectItem>
                      <SelectItem value="quality_issue">Quality Issue</SelectItem>
                      <SelectItem value="customer_request">Customer Request</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Reason Description</Label>
                  <Textarea
                    value={formData.reasonDescription}
                    onChange={(e) => setFormData({ ...formData, reasonDescription: e.target.value })}
                    placeholder="Provide details about the return reason"
                    disabled={loading}
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Refund Amount (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.refundAmount}
                      onChange={(e) => setFormData({ ...formData, refundAmount: e.target.value })}
                      disabled={loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Adjustment Amount (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.adjustmentAmount}
                      onChange={(e) => setFormData({ ...formData, adjustmentAmount: e.target.value })}
                      disabled={loading}
                    />
                  </div>
                </div>

                {/* Automatically returned to Godown Inventory */}

                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Additional notes"
                    disabled={loading}
                    rows={2}
                  />
                </div>

                <div className="flex gap-2 pt-4">
                  <Button onClick={handleSave} disabled={loading} className="flex-1">
                    {loading ? "Saving..." : editingId ? "Update Return" : "Record Return"}
                  </Button>
                  <Button variant="outline" onClick={() => setShowDialog(false)} disabled={loading}>
                    Cancel
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Returns</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <RotateCcw size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold whitespace-nowrap sm:text-2xl">{stats.total}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pending</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-yellow-100 text-yellow-600 dark:bg-yellow-500/15 dark:text-yellow-400">
                <Clock size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold text-yellow-600 whitespace-nowrap sm:text-2xl">{stats.pending}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Approved</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                <CheckCircle2 size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold text-blue-600 whitespace-nowrap sm:text-2xl">{stats.approved}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Processed</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-400">
                <PackageCheck size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold text-green-600 whitespace-nowrap sm:text-2xl">{stats.processed}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Birds</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <Bird size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold whitespace-nowrap sm:text-2xl">{stats.totalBirds}</div>
            </CardContent>
          </Card>
          <Card className="min-w-0">
            <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0 px-3 sm:px-6">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Refund</CardTitle>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                <IndianRupee size={18} />
              </span>
            </CardHeader>
            <CardContent className="px-3 sm:px-6">
              <div className="text-xl font-bold whitespace-nowrap sm:text-2xl">₹{stats.totalRefund.toFixed(2)}</div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="rounded-2xl p-4 print:hidden">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div className="md:flex-1 md:min-w-[220px]">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                <Input
                  className="h-10 rounded-full pl-9 w-full"
                  placeholder="Search by return number, customer, or invoice..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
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
                <SelectTrigger className="w-full sm:w-[200px] !h-10 rounded-full">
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
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-[180px] !h-10 rounded-full">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="processed">Processed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </Card>

        {/* Returns Table */}
        <Card>
          <CardContent className="pt-6">
            {loading && !returns.length ? (
              <div className="text-center py-8 text-muted-foreground">Loading returns...</div>
            ) : filteredReturns.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <AlertTriangle className="mx-auto mb-2" size={48} />
                <p>No returns found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table className="min-w-[920px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Return #</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Sale Invoice</TableHead>
                      <TableHead>Chicken</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead className="text-right">Birds</TableHead>
                      <TableHead className="text-right">Weight</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead className="text-right">Refund</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredReturns.map((birdReturn) => {
                      const weight = returnWeightKg(birdReturn)
                      return (
                      <TableRow 
                        key={birdReturn.id}
                        className={
                          birdReturn.returnReason === 'sick'
                            ? "bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/20 dark:hover:bg-amber-950/30"
                            : ""
                        }
                      >
                        <TableCell className="font-medium">{birdReturn.returnNumber}</TableCell>
                        <TableCell>{new Date(birdReturn.returnDate).toLocaleDateString()}</TableCell>
                        <TableCell>{birdReturn.sale?.invoiceNumber || '-'}</TableCell>
                        <TableCell>
                          <BirdTypeBadge value={salesList.find((s) => s.id === birdReturn.saleId)?.birdType} />
                        </TableCell>
                        <TableCell>{birdReturn.customerName}</TableCell>
                        <TableCell className="text-right">{birdReturn.numberOfBirdsReturned ?? (birdReturn as any).number_of_birds_returned ?? '-'}</TableCell>
                        <TableCell className="text-right">{weight == null ? "-" : `${weight.toFixed(2)} kg`}</TableCell>
                        <TableCell>
                          {birdReturn.returnReason === 'sick' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                              Sick
                            </span>
                          ) : birdReturn.returnReason === 'dead' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300">
                              Dead
                            </span>
                          ) : (
                            <span className="text-sm font-medium">{getReasonLabel(birdReturn.returnReason)}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">₹{Number(birdReturn.refundAmount || 0).toFixed(2)}</TableCell>
                        <TableCell>{getStatusBadge(birdReturn.status)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setViewingReturn(birdReturn)}
                              disabled={loading}
                              aria-label="View return"
                            >
                              <Eye size={14} />
                            </Button>
                            {birdReturn.status === 'pending' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleApprove(birdReturn.id)}
                                  disabled={loading}
                                  className="text-green-600 hover:text-green-700"
                                >
                                  <CheckCircle size={14} className="mr-1" />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleReject(birdReturn.id)}
                                  disabled={loading}
                                  className="text-red-600 hover:text-red-700"
                                >
                                  <XCircle size={14} className="mr-1" />
                                  Reject
                                </Button>
                              </>
                            )}
                            {birdReturn.status === 'approved' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleProcess(birdReturn.id)}
                                disabled={loading}
                                className="text-blue-600 hover:text-blue-700"
                              >
                                <Package size={14} className="mr-1" />
                                Process
                              </Button>
                            )}
                            {birdReturn.status !== 'processed' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleEdit(birdReturn)}
                                  disabled={loading}
                                >
                                  <Edit2 size={14} />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleDelete(birdReturn.id)}
                                  disabled={loading}
                                  className="text-red-600 hover:text-red-700"
                                >
                                  <Trash2 size={14} />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={!!viewingReturn} onOpenChange={(open) => { if (!open) setViewingReturn(null) }}>
          <DialogContent className="max-sm:max-w-[calc(100%-2rem)] sm:max-w-xl lg:max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>View Return</DialogTitle>
              <p className="sr-only">View bird return details</p>
            </DialogHeader>
            {viewingReturn && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Return #</p>
                  <p className="font-medium">{viewingReturn.returnNumber || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Date</p>
                  <p className="font-medium">{viewingReturn.returnDate ? new Date(viewingReturn.returnDate).toLocaleDateString() : "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Sale Invoice</p>
                  <p className="font-medium">{viewingReturn.sale?.invoiceNumber || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Chicken type</p>
                  <div className="mt-1">
                    <BirdTypeBadge value={salesList.find((s) => s.id === viewingReturn.saleId)?.birdType} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Customer</p>
                  <p className="font-medium">{viewingReturn.customerName || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Birds Returned</p>
                  <p className="font-medium">{viewingReturn.numberOfBirdsReturned ?? "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Weight</p>
                  <p className="font-medium">
                    {(() => {
                      const weight = returnWeightKg(viewingReturn)
                      return weight == null ? "-" : `${weight.toFixed(2)} kg`
                    })()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Reason</p>
                  <p className="font-medium">{getReasonLabel(viewingReturn.returnReason)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <div className="mt-1">{getStatusBadge(viewingReturn.status)}</div>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Reason Description</p>
                  <p className="font-medium">{viewingReturn.reasonDescription || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Refund</p>
                  <p className="font-medium">₹{Number(viewingReturn.refundAmount || 0).toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Adjustment</p>
                  <p className="font-medium">₹{Number(viewingReturn.adjustmentAmount || 0).toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Returned to Inventory</p>
                  <p className="font-medium">{viewingReturn.returnedToInventory ? "Yes" : "No"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Location</p>
                  <p className="font-medium">{viewingReturn.inventoryLocation || "-"}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Notes</p>
                  <p className="font-medium">{viewingReturn.notes || "-"}</p>
                </div>
                <div className="sm:col-span-2 flex justify-end pt-2">
                  <Button variant="outline" onClick={() => setViewingReturn(null)}>Close</Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  )
}
