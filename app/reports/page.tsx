"use client"

import { useState } from "react"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DatePicker } from "@/components/ui/date-picker"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Download, Table as TableIcon, BarChart3, PieChart as PieChartIcon, FileText, IndianRupee, TrendingDown, TrendingUp, Receipt, Wallet, Percent, ShoppingCart, Bird, Weight, CheckCircle, Package, PackagePlus, AlertTriangle, Clock, Skull, Calculator, AlertCircle, Users, Home, Tag, MinusCircle, Scale } from "lucide-react"
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { toast } from "sonner"
import { getApiBaseUrl } from "@/lib/api-base-url"
import { mortalityApi } from "@/lib/api"
import { formatDate, toDateOnlyString } from "@/lib/date-utils"
import { BirdTypeBadge, BirdTypeOption } from "@/components/bird-type-badge"
import { BIRD_TYPES, birdTypeLabel, birdTypeTone, normalizeBirdTypeUi } from "@/lib/bird-types"

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D']

const rowBirdType = (row: any) =>
  normalizeBirdTypeUi(row?.birdType || row?.purchaseOrder?.birdType)

const matchesChickenType = (filter: string, row: any) =>
  filter === 'all' || rowBirdType(row) === filter

function typeBreakdown(
  rows: any[],
  birdsOf: (row: any) => number,
  weightOf: (row: any) => number,
  amountOf: (row: any) => number,
) {
  return BIRD_TYPES.map(({ value, label }) => {
    const typed = rows.filter((row) => rowBirdType(row) === value)
    return {
      birdType: value,
      label,
      count: typed.length,
      birds: typed.reduce((sum, row) => sum + birdsOf(row), 0),
      weight: typed.reduce((sum, row) => sum + weightOf(row), 0),
      amount: typed.reduce((sum, row) => sum + amountOf(row), 0),
    }
  }).filter((row) => row.count > 0)
}

function ChickenTypeBreakdown({
  rows,
}: {
  rows: { birdType: string; label: string; count: number; birds: number; weight: number; amount: number }[]
}) {
  if (!rows.length) return null
  return (
    <div className="overflow-x-auto">
      <p className="text-sm font-medium mb-2">Chicken type totals</p>
      <Table className="min-w-[520px]">
        <TableHeader>
          <TableRow>
            <TableHead>Chicken Type</TableHead>
            <TableHead className="text-right">Count</TableHead>
            <TableHead className="text-right">Birds</TableHead>
            <TableHead className="text-right">Weight</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.birdType}>
              <TableCell><BirdTypeBadge value={row.birdType} /></TableCell>
              <TableCell className="text-right">{row.count}</TableCell>
              <TableCell className="text-right">{row.birds}</TableCell>
              <TableCell className="text-right">{row.weight.toFixed(2)} kg</TableCell>
              <TableCell className="text-right">₹{row.amount.toFixed(2)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

const isWeightLossFormulaRow = (row: any) => {
  const text = [
    row?.documentNo,
    row?.party,
    row?.invoiceNumber,
    row?.saleNo,
    row?.customerName,
  ].map((v) => String(v ?? '')).join(' ')
  return /inward/i.test(text) && /available/i.test(text)
}

type ViewMode = 'table' | 'chart' | 'pie'

export default function ReportsPage() {
  const [startDate, setStartDate] = useState<string>("")
  const [endDate, setEndDate] = useState<string>("")
  const [chickenTypeFilter, setChickenTypeFilter] = useState<string>("all")
  const [loading, setLoading] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('table')

  const [profitLossData, setProfitLossData] = useState<any>(null)
  const [expenseData, setExpenseData] = useState<any>(null)
  const [farmWiseData, setFarmWiseData] = useState<any>(null)
  const [customerWiseData, setCustomerWiseData] = useState<any>(null)
  const [purchaseData, setPurchaseData] = useState<any>(null)
  const [salesData, setSalesData] = useState<any>(null)
  const [godownSalesData, setGodownSalesData] = useState<any>(null)
  const [godownInwardData, setGodownInwardData] = useState<any>(null)
  const [weightLossData, setWeightLossData] = useState<any>(null)
  const [mortalityData, setMortalityData] = useState<any>(null)
  const [outstandingData, setOutstandingData] = useState<any>(null)
  const [stockData, setStockData] = useState<any>(null)

  const isInSelectedRange = (value?: string | Date | null) => {
    const d = toDateOnlyString(value)
    if (!d) return false
    if (startDate && d < startDate) return false
    if (endDate && d > endDate) return false
    return true
  }

  const filterMortalityRows = (rows: any[]) =>
    (rows || []).filter((record: any) =>
      isInSelectedRange(record.purchaseDate || record.mortalityDate || record.createdAt)
    )

  const fetchReport = async (endpoint: string, setter: Function) => {
    const token = localStorage.getItem('token')
    const params = new URLSearchParams()
    if (startDate) params.append('startDate', startDate)
    if (endDate) params.append('endDate', endDate)

    const response = await fetch(`${getApiBaseUrl()}/reports/${endpoint}?${params}`, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (!response.ok) throw new Error(`Failed to fetch ${endpoint}`)
    const data = await response.json()
    if (endpoint === 'weight-loss' && data?.details) {
      data.details = data.details.filter((row: any) => !isWeightLossFormulaRow(row))
    }
    setter(data)
  }

  const downloadCSV = (data: any[], filename: string) => {
    if (!data || data.length === 0) return toast.error('No data')
    const headers = Object.keys(data[0]).join(',')
    const rows = data.map(row => Object.values(row).join(',')).join('\n')
    const csv = `${headers}\n${rows}`
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`
    a.click()
  }

  const downloadAllPDF = async () => {
    if (!profitLossData && !purchaseData && !salesData && !godownSalesData && !godownInwardData && !weightLossData && !mortalityData && !expenseData && !farmWiseData && !customerWiseData && !outstandingData && !stockData) {
      return toast.error('Generate reports first')
    }
    const { default: jsPDF } = await import('jspdf')
    const { default: autoTable } = await import('jspdf-autotable')
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const dateLabel = `${startDate} to ${endDate}`
    const typeLabel = chickenTypeFilter === 'all' ? 'All chicken types' : birdTypeLabel(chickenTypeFilter)
    doc.setFontSize(16)
    doc.text('Business Reports', 14, 20)
    doc.setFontSize(10)
    doc.text(`Date Range: ${dateLabel}  |  Chicken Type: ${typeLabel}`, 14, 28)
    let y = 34

    const noData = (cols: number) => [[...(new Array(cols - 1).fill('')), 'No Data Available']]
    const sections: { title: string; headers: string[]; rows: (string | number)[][] }[] = []

    sections.push({
      title: 'Profit & Loss',
      headers: ['Metric', 'Value'],
      rows: (profitLossData?.summary || salesData || godownSalesData)
        ? [
            ['Total Revenue', `Rs. ${Number(profitLossData?.summary?.totalRevenue || 0).toFixed(2)}`],
            ['Opening Stock', `Rs. ${Number(profitLossData?.summary?.openingStock || 0).toFixed(2)}`],
            ['Available Stock', `Rs. ${Number(profitLossData?.summary?.availableStock || 0).toFixed(2)}`],
            ['Purchase', `Rs. ${Number(profitLossData?.summary?.totalPurchase || 0).toFixed(2)}`],
            ['COGS', `Rs. ${Number(profitLossData?.summary?.cogs || 0).toFixed(2)}`],
            ['Expenses', `Rs. ${Number(profitLossData?.summary?.totalExpenses || 0).toFixed(2)}`],
            ['Net Profit', `Rs. ${Number(profitLossData?.summary?.netProfit || 0).toFixed(2)}`],
          ]
        : noData(2),
    })

    sections.push({
      title: 'Purchases',
      headers: ['Order #', 'Date', 'Supplier', 'Type', 'Birds', 'Weight', 'Rate/KG', 'Amount', 'Paid Amount', 'Balance', 'Status'],
      rows: purchaseRows.length
        ? purchaseRows.map((p: any) => {
            const amount = parseFloat(p.netAmount || p.totalAmount || 0)
            const paid = parseFloat(p.totalPaymentMade || 0)
            const balance = p.balanceAmount != null && p.balanceAmount !== '' ? parseFloat(p.balanceAmount) : Math.max(0, amount - paid)
            return [
              p.orderNumber || '', new Date(p.orderDate).toLocaleDateString('en-GB'), p.supplierName || '',
              birdTypeLabel(rowBirdType(p)),
              String(p.numberOfBirds || p.totalBirds || 0),
              `${(parseFloat(p.totalWeight) || parseFloat(p.quantity) || 0).toFixed(2)} kg`,
              `Rs. ${parseFloat(p.ratePerKg || 0).toFixed(2)}`,
              `Rs. ${amount.toFixed(2)}`,
              `Rs. ${paid.toFixed(2)}`,
              `Rs. ${balance.toFixed(2)}`,
              p.purchasePaymentStatus || '',
            ]
          })
        : noData(11),
    })

    sections.push({
      title: 'Sales',
      headers: ['Bill No', 'Date', 'Customer', 'Type', 'Birds', 'Weight', 'Rate/KG', 'Amount', 'Paid Amount', 'Balance', 'Total Amount', 'Status'],
      rows: salesRows.length
        ? salesRows.map((s: any) => {
            const amount = parseFloat(s.netAmount || 0)
            const paid = parseFloat(s.amountReceived || 0)
            const totalAmount = parseFloat(s.totalAmount || s.grossAmount || amount || 0)
            return [
              s.invoiceNumber || '', new Date(s.saleDate).toLocaleDateString('en-GB'), s.customerName || '',
              birdTypeLabel(rowBirdType(s)),
              String(s.totalBirds || s.numberOfBirds || 0),
              `${(parseFloat(s.totalWeight) || parseFloat(s.quantity) || 0).toFixed(2)} kg`,
              `Rs. ${parseFloat(s.unitPrice || 0).toFixed(2)}`,
              `Rs. ${amount.toFixed(2)}`,
              `Rs. ${paid.toFixed(2)}`,
              `Rs. ${Math.max(0, amount - paid).toFixed(2)}`,
              `Rs. ${totalAmount.toFixed(2)}`,
              s.paymentStatus || '',
            ]
          })
        : noData(12),
    })

    sections.push({
      title: 'Godown Inward',
      headers: ['Inward No', 'Date', 'Supplier', 'Type', 'Birds', 'Weight', 'Rate/KG', 'Amount', 'Paid Amount', 'Weight Loss'],
      rows: godownInwardRows.length
        ? godownInwardRows.map((e: any) => [
            e.inwardNo || '', new Date(e.entryDate).toLocaleDateString('en-GB'), e.supplierName || '',
            birdTypeLabel(rowBirdType(e)),
            String(e.birds || e.numberOfBirds || 0),
            `${parseFloat(e.weight || e.actualWeight || e.totalWeight || 0).toFixed(2)} kg`,
            `Rs. ${parseFloat(e.ratePerKg || 0).toFixed(2)}`,
            `Rs. ${parseFloat(e.amount || e.totalAmount || 0).toFixed(2)}`,
            `Rs. ${parseFloat(e.paidAmount || 0).toFixed(2)}`,
            `${parseFloat(e.weightLoss || 0).toFixed(2)} kg`,
          ])
        : noData(10),
    })

    const wlNum = (v: any) => {
      const x = Number(v)
      return Number.isFinite(x) ? x : 0
    }

    sections.push({
      title: 'Weight Loss (Total & Part-wise)',
      headers: ['Part', 'Documents', 'Birds', 'From Weight', 'Recorded Weight', 'Weight Loss', 'Loss %'],
      rows: weightLossChannels.length
        ? [
            ...weightLossChannels.map((c: any) => [
              c.label || '',
              String(c.documents || 0),
              String(c.birds || 0),
              `${wlNum(c.purchaseWeight).toFixed(2)} kg`,
              `${wlNum(c.recordedWeight).toFixed(2)} kg`,
              `${wlNum(c.weightLoss).toFixed(2)} kg`,
              `${wlNum(c.lossPercent).toFixed(2)}%`,
            ]),
            [
              'Total',
              String(weightLossChannels.reduce((s: number, c: any) => s + wlNum(c.documents), 0)),
              String(weightLossSummary?.totalBirds || 0),
              `${wlNum(weightLossSummary?.totalPurchaseWeight).toFixed(2)} kg`,
              `${wlNum(weightLossSummary?.totalRecordedWeight).toFixed(2)} kg`,
              `${wlNum(weightLossSummary?.totalLoss).toFixed(2)} kg`,
              `${wlNum(weightLossSummary?.lossPercent).toFixed(2)}%`,
            ],
          ]
        : noData(7),
    })

    if (weightLossDetails.length) {
      sections.push({
        title: 'Weight Loss Details',
        headers: ['Part', 'Document No', 'Date', 'Party', 'Purchase Bill', 'Type', 'Birds', 'From Weight', 'Recorded Weight', 'Weight Loss', 'Loss %'],
        rows: weightLossDetails.map((r: any) => [
          r.channelLabel || r.channel || '',
          r.documentNo || '',
          r.date ? new Date(r.date).toLocaleDateString('en-GB') : '',
          r.party || '',
          r.purchaseBillNo || '',
          birdTypeLabel(rowBirdType(r)),
          String(r.birds || 0),
          `${wlNum(r.purchaseWeight).toFixed(2)} kg`,
          r.recordedWeight == null ? 'Not weighed' : `${wlNum(r.recordedWeight).toFixed(2)} kg`,
          r.weightLoss == null ? 'Not weighed' : `${wlNum(r.weightLoss).toFixed(2)} kg`,
          r.lossPercent == null ? 'Not weighed' : `${wlNum(r.lossPercent).toFixed(2)}%`,
        ]),
      })
    }

    sections.push({
      title: 'Godown Sales',
      headers: ['Bill No', 'Date', 'Customer', 'Type', 'Birds', 'Weight', 'Rate/KG', 'Amount', 'Paid Amount', 'Balance', 'Total Amount', 'Status'],
      rows: godownSalesRows.length
        ? godownSalesRows.map((s: any) => {
            const totalAmount = parseFloat(s.totalAmount || 0)
            const paid = parseFloat(s.amountReceived || 0)
            return [
              s.invoiceNumber || s.saleNo || '', new Date(s.saleDate).toLocaleDateString('en-GB'), s.customerName || '',
              birdTypeLabel(rowBirdType(s)),
              String(s.numberOfBirds || 0),
              `${parseFloat(s.totalWeight || 0).toFixed(2)} kg`,
              `Rs. ${parseFloat(s.ratePerKg || 0).toFixed(2)}`,
              `Rs. ${totalAmount.toFixed(2)}`,
              `Rs. ${paid.toFixed(2)}`,
              `Rs. ${Math.max(0, totalAmount - paid).toFixed(2)}`,
              `Rs. ${totalAmount.toFixed(2)}`,
              s.paymentStatus || '',
            ]
          })
        : noData(12),
    })

    sections.push({
      title: 'Mortality',
      headers: ['Date', 'Type', 'Birds Died', 'Weight (kg)', 'Amount'],
      rows: mortalityRows.length
        ? mortalityRows.map((record: any) => [
            formatDate(record.purchaseDate || record.mortalityDate || record.createdAt || ''),
            birdTypeLabel(rowBirdType(record)),
            String(parseFloat(record.numberOfBirdsDied || record.mortalityBirds || 0).toFixed(0)),
            `${parseFloat(record.weightOfDeadBirds || record.mortalityWeight || 0).toFixed(2)} kg`,
            `Rs. ${parseFloat(record.amount || record.mortalityDeduction || 0).toFixed(2)}`,
          ])
        : noData(5),
    })

    sections.push({
      title: 'Available Stock',
      headers: ['Metric', 'Value'],
      rows: stockData
        ? [
            ['Birds in Godown', String(stockView.currentStock ?? 0)],
            ['Bird Weight', `${(stockView.currentWeight ?? 0).toFixed(2)} kg`],
            ['Bird Value', `Rs. ${Number(stockView.currentValue || 0).toFixed(2)}`],
          ]
        : noData(2),
    })

    if (chickenTypeFilter === 'all' && stockByType.some((row: any) => n(row.birds) > 0 || n(row.weight) > 0)) {
      sections.push({
        title: 'Stock by Chicken Type',
        headers: ['Chicken Type', 'Birds', 'Weight', 'Value'],
        rows: stockByType
          .filter((row: any) => n(row.birds) > 0 || n(row.weight) > 0)
          .map((row: any) => [
            birdTypeLabel(row.birdType),
            String(row.birds || 0),
            `${n(row.weight).toFixed(2)} kg`,
            `Rs. ${n(row.value).toFixed(2)}`,
          ]),
      })
    }

    if (stockData?.inventory?.length) {
      sections.push({
        title: 'Inventory Items',
        headers: ['Name', 'Type', 'Stock Level', 'Unit', 'Reorder Level'],
        rows: stockData.inventory.map((i: any) => [
          i.name || '', i.type || i.itemType || '-',
          String(i.currentStockLevel ?? 0), i.unit || 'kg',
          String(i.reorderLevel || '-'),
        ]),
      })
    }

    sections.push({
      title: 'Expenses by Category',
      headers: ['Category', 'Amount', 'Percentage', 'Count'],
      rows: expenseData?.breakdown?.length
        ? expenseData.breakdown.map((e: any) => [
            e.category || '', `Rs. ${(e.amount || 0).toFixed(2)}`, `${(e.percentage || 0).toFixed(1)}%`, String(e.count || 0),
          ])
        : noData(4),
    })

    sections.push({
      title: 'Expense Details',
      headers: ['Date', 'Owner', 'Category', 'Description', 'Amount', 'Payment', 'Notes'],
      rows: expenseData?.expenses?.length
        ? expenseData.expenses.map((e: any) => [
            e.expenseDate ? new Date(e.expenseDate).toLocaleDateString('en-GB') : '',
            e.expenseOwner || '',
            e.category || '',
            e.description || '',
            `Rs. ${parseFloat(e.amount || 0).toFixed(2)}`,
            String(e.paymentMethod || '').replace(/_/g, ' '),
            e.notes || '',
          ])
        : noData(7),
    })

    sections.push({
      title: 'Farm-wise Profit',
      headers: ['Farmer', 'Orders', 'Total Cost', 'Weight'],
      rows: farmReport?.farms?.length
        ? farmReport.farms.map((f: any) => [
            f.farmerName || '', String(f.totalOrders || 0), `Rs. ${(f.totalCost || 0).toFixed(2)}`, `${(f.totalWeight || 0).toFixed(2)} kg`,
          ])
        : noData(4),
    })

    sections.push({
      title: 'Customer-wise Sales',
      headers: ['Customer', 'Sales', 'Revenue', 'Quantity'],
      rows: customerReport?.customers?.length
        ? customerReport.customers.map((c: any) => [
            c.customerName || '', String(c.totalSales || 0), `Rs. ${(c.totalRevenue || 0).toFixed(2)}`, `${(c.totalQuantity || 0).toFixed(2)}`,
          ])
        : noData(4),
    })

    sections.push({
      title: 'Outstanding',
      headers: ['Retailer', 'Total Sales', 'Received', 'Outstanding'],
      rows: outstandingData?.data?.length
        ? outstandingData.data.slice(0, 50).map((r: any) => [
            r.name || '', `Rs. ${(r.totalSales || 0).toLocaleString('en-IN')}`, `Rs. ${(r.totalReceived || 0).toLocaleString('en-IN')}`, `Rs. ${(r.outstanding || 0).toLocaleString('en-IN')}`,
          ])
        : noData(4),
    })

    sections.forEach((sec, i) => {
      if (i > 0) y += 6
      doc.setFontSize(12)
      doc.text(sec.title, 14, y)
      y += 6
      autoTable(doc, {
        head: [sec.headers],
        body: sec.rows,
        startY: y,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [55, 65, 81], textColor: 255 },
        margin: { left: 14, right: 14 },
      })
      y = (doc as any).lastAutoTable.finalY + 4
    })

    doc.save(`reports_${startDate}_${endDate}.pdf`)
  }

  const fetchMortalityReport = async () => {
    const data = await mortalityApi.getAll(startDate, endDate)
    const rows = Array.isArray(data) ? data : []
    setMortalityData(filterMortalityRows(rows))
  }

  const generateAllReports = async () => {
    if (!startDate || !endDate) return toast.error('Select date range')
    setLoading(true)
    try {
      const run = (task: Promise<any>) => task.catch((error: any) => {
        toast.error(error.message || 'Failed to load report')
      })
      await Promise.all([
        run(fetchReport('profit-loss', setProfitLossData)),
        run(fetchReport('expense-breakdown', setExpenseData)),
        run(fetchReport('farm-wise-profit', setFarmWiseData)),
        run(fetchReport('customer-wise-sales', setCustomerWiseData)),
        run(fetchReport('purchases', setPurchaseData)),
        run(fetchReport('sales', setSalesData)),
        run(fetchReport('godown-sales', setGodownSalesData)),
        run(fetchReport('godown-inward', setGodownInwardData)),
        run(fetchReport('weight-loss', setWeightLossData)),
        run(fetchMortalityReport()),
        run(fetchReport('outstanding', setOutstandingData)),
        run(fetchStockReport()),
      ])
    } finally {
      setLoading(false)
    }
  }

  const fetchStockReport = async () => {
    const token = localStorage.getItem('token')
    const headers = { Authorization: `Bearer ${token}` }
    const godownRes = await fetch(`${getApiBaseUrl()}/godown/summary`, { headers })
    if (!godownRes.ok) throw new Error('Failed to fetch godown summary')
    const godownData = await godownRes.json()
    let inventoryData: any[] = []
    try {
      const inventoryRes = await fetch(`${getApiBaseUrl()}/inventory`, { headers })
      if (inventoryRes.ok) inventoryData = await inventoryRes.json()
    } catch {
      inventoryData = []
    }
    setStockData({ godown: godownData, inventory: Array.isArray(inventoryData) ? inventoryData : [] })
  }

  const salesRows = (salesData?.sales || []).filter(
    (s: any) => String(s.saleMode || 'from_vehicle') !== 'from_godown' && matchesChickenType(chickenTypeFilter, s),
  )
  const n = (v: any) => {
    const x = Number(v)
    return Number.isFinite(x) ? x : 0
  }
  const normalizeStatus = (value: any) => String(value || '').trim().toLowerCase()
  const salesSummaryDerived = {
    totalSales: salesRows.length,
    totalBirds: salesRows.reduce((sum: number, s: any) => sum + n(s.totalBirds || s.numberOfBirds || s.birds || s.quantity), 0),
    totalWeight: salesRows.reduce((sum: number, s: any) => sum + n(s.totalWeight || s.weight || s.quantity || s.totalQuantity), 0),
    totalRevenue: salesRows.reduce((sum: number, s: any) => sum + n(s.netAmount || s.totalAmount || s.amount || s.totalNetAmount), 0),
    totalWeightShortageKg: salesRows.reduce((sum: number, s: any) => {
      const kg = n(s.weightShortageKg)
      if (kg > 0) return sum + kg
      const shortageAmount = n(s.weightShortage)
      const rate = n(s.unitPrice)
      return sum + (shortageAmount > 0 && rate > 0 ? shortageAmount / rate : 0)
    }, 0),
    totalDeductions: salesRows.reduce((sum: number, s: any) => {
      const weightShortageAmount = n(s.weightShortage)
      const mortality = n(s.mortalityDeduction)
      const other = n(s.otherDeduction)
      return sum + weightShortageAmount + mortality + other
    }, 0),
    totalPaid: salesRows.filter((s: any) => normalizeStatus(s.paymentStatus || s.status) === 'paid').length,
    totalPending: salesRows.filter((s: any) => normalizeStatus(s.paymentStatus || s.status) === 'pending').length,
    totalPartial: salesRows.filter((s: any) => normalizeStatus(s.paymentStatus || s.status) === 'partial').length,
  }
  const salesSummary = {
    totalSales: salesSummaryDerived.totalSales,
    totalBirds: salesSummaryDerived.totalBirds,
    totalWeight: salesSummaryDerived.totalWeight,
    totalRevenue: salesSummaryDerived.totalRevenue,
    totalDeductions: salesSummaryDerived.totalDeductions,
    totalWeightShortageKg: salesSummaryDerived.totalWeightShortageKg,
    totalPaid: salesSummaryDerived.totalPaid,
    totalPending: salesSummaryDerived.totalPending,
    totalPartial: salesSummaryDerived.totalPartial,
  }

  const purchaseRows = (purchaseData?.purchases || []).filter((p: any) => matchesChickenType(chickenTypeFilter, p))
  const purchaseSummaryDerived = {
    totalOrders: purchaseRows.length,
    totalBirds: purchaseRows.reduce((sum: number, p: any) => sum + n(p.totalBirds || p.numberOfBirds || p.birds || p.quantity), 0),
    totalWeight: purchaseRows.reduce((sum: number, p: any) => sum + n(p.totalWeight || p.weight || p.quantity || p.totalQuantity), 0),
    totalAmount: purchaseRows.reduce((sum: number, p: any) => sum + n(p.netAmount || p.totalAmount || p.amount || p.totalNetAmount), 0),
    totalPaid: purchaseRows.filter((p: any) => normalizeStatus(p.purchasePaymentStatus || p.paymentStatus || p.status) === 'paid').length,
    totalPending: purchaseRows.filter((p: any) => normalizeStatus(p.purchasePaymentStatus || p.paymentStatus || p.status) === 'pending').length,
    totalPartial: purchaseRows.filter((p: any) => normalizeStatus(p.purchasePaymentStatus || p.paymentStatus || p.status) === 'partial').length,
  }

  const purchaseSummary = {
    totalOrders: purchaseSummaryDerived.totalOrders,
    totalBirds: purchaseSummaryDerived.totalBirds,
    totalWeight: purchaseSummaryDerived.totalWeight,
    totalAmount: purchaseSummaryDerived.totalAmount,
    totalPaid: purchaseSummaryDerived.totalPaid,
    totalPending: purchaseSummaryDerived.totalPending,
    totalPartial: purchaseSummaryDerived.totalPartial,
  }

  const godownSalesRows = (godownSalesData?.sales || []).filter((s: any) => matchesChickenType(chickenTypeFilter, s))
  const godownSalesSummary = {
    totalSales: godownSalesRows.length,
    totalAmount: godownSalesRows.reduce((sum: number, s: any) => sum + n(s.totalAmount || s.amount || s.netAmount), 0),
    totalBirds: godownSalesRows.reduce((sum: number, s: any) => sum + n(s.numberOfBirds || s.totalBirds || s.birds || s.quantity), 0),
  }

  const vehicleRevenue = salesSummary.totalRevenue
  const godownRevenue = godownSalesSummary.totalAmount
  const combinedRevenue = vehicleRevenue + godownRevenue
  const combinedSalesSummary = {
    ...salesSummary,
    totalSales: salesSummary.totalSales + godownSalesSummary.totalSales,
    totalBirds: salesSummary.totalBirds + godownSalesSummary.totalBirds,
    totalWeight: salesSummary.totalWeight + godownSalesRows.reduce((sum: number, s: any) => sum + n(s.totalWeight || s.weight || s.quantity), 0),
    totalRevenue: combinedRevenue,
    totalPaid: salesSummary.totalPaid + godownSalesRows.filter((s: any) => normalizeStatus(s.paymentStatus || s.status) === 'paid').length,
    totalPending: salesSummary.totalPending + godownSalesRows.filter((s: any) => normalizeStatus(s.paymentStatus || s.status) === 'pending').length,
    totalPartial: salesSummary.totalPartial + godownSalesRows.filter((s: any) => normalizeStatus(s.paymentStatus || s.status) === 'partial').length,
  }
  const combinedSaleRows = [
    ...salesRows.map((s: any) => ({ ...s, _source: 'Vehicle' })),
    ...godownSalesRows.map((s: any) => ({
      ...s,
      _source: 'Godown',
      invoiceNumber: s.invoiceNumber || s.saleNo,
      netAmount: s.totalAmount,
      amountReceived: s.amountReceived,
      unitPrice: s.ratePerKg,
      totalBirds: s.numberOfBirds,
      totalWeight: s.totalWeight,
      quantity: s.totalWeight,
    })),
  ].sort((a: any, b: any) => String(b.saleDate || '').localeCompare(String(a.saleDate || '')))

  const customerMap: Record<string, { customerName: string; totalSales: number; totalRevenue: number; totalQuantity: number }> = {}
  const addCustomerSale = (name: string, revenue: number, qty: number) => {
    const key = name || 'Unknown'
    if (!customerMap[key]) customerMap[key] = { customerName: key, totalSales: 0, totalRevenue: 0, totalQuantity: 0 }
    customerMap[key].totalSales += 1
    customerMap[key].totalRevenue += revenue
    customerMap[key].totalQuantity += qty
  }
  salesRows.forEach((s: any) => addCustomerSale(s.customerName || 'Unknown', n(s.netAmount || s.totalAmount), n(s.quantity || s.totalWeight)))
  godownSalesRows.forEach((s: any) => addCustomerSale(s.customerName || 'Unknown', n(s.totalAmount || s.netAmount), n(s.totalWeight || s.quantity)))
  const combinedCustomers = Object.values(customerMap).sort((a, b) => b.totalRevenue - a.totalRevenue)
  const customerReport = (salesData || godownSalesData)
    ? {
        customers: combinedCustomers,
        summary: {
          totalCustomers: combinedCustomers.length,
          totalRevenue: combinedRevenue,
          totalSales: combinedSalesSummary.totalSales,
        },
      }
    : customerWiseData

  const farmMap: Record<string, { farmerName: string; totalOrders: number; totalCost: number; totalWeight: number }> = {}
  purchaseRows.forEach((p: any) => {
    const key = p.farmerId || p.supplierName || 'Unknown'
    if (!farmMap[key]) farmMap[key] = { farmerName: p.supplierName || 'Unknown', totalOrders: 0, totalCost: 0, totalWeight: 0 }
    farmMap[key].totalOrders += 1
    farmMap[key].totalCost += n(p.netAmount || p.totalAmount)
    farmMap[key].totalWeight += n(p.totalWeight || p.quantity)
  })
  const derivedFarms = Object.values(farmMap).sort((a, b) => b.totalCost - a.totalCost)
  const farmReport = purchaseData
    ? {
        farms: derivedFarms,
        summary: {
          totalFarms: derivedFarms.length,
          totalCost: derivedFarms.reduce((sum, f) => sum + f.totalCost, 0),
          totalOrders: purchaseRows.length,
        },
      }
    : farmWiseData

  const godownInwardRows = (godownInwardData?.entries || []).filter((e: any) => matchesChickenType(chickenTypeFilter, e))
  const godownInwardSummary = {
    totalEntries: godownInwardRows.length,
    totalBirds: godownInwardRows.reduce((sum: number, e: any) => sum + n(e.birds || e.numberOfBirds), 0),
    totalWeight: godownInwardRows.reduce((sum: number, e: any) => sum + n(e.weight || e.actualWeight || e.totalWeight), 0),
    totalAmount: godownInwardRows.reduce((sum: number, e: any) => sum + n(e.amount || e.totalAmount), 0),
    totalWeightLoss: godownInwardRows.reduce((sum: number, e: any) => sum + n(e.weightLoss), 0),
  }

  const summarizeWeightLossChannel = (key: string, label: string, rows: any[]) => {
    const birds = rows.reduce((sum: number, row: any) => sum + n(row.birds), 0)
    const purchaseWeight = rows.reduce((sum: number, row: any) => sum + n(row.purchaseWeight), 0)
    const recordedWeight = rows.reduce((sum: number, row: any) => sum + n(row.recordedWeight), 0)
    const measured = rows.filter((row: any) => row.weightLoss != null && Number.isFinite(Number(row.weightLoss)))
    const weightLoss = measured.reduce((sum: number, row: any) => sum + n(row.weightLoss), 0)
    return {
      key,
      label,
      documents: rows.length,
      birds,
      purchaseWeight,
      recordedWeight,
      weightLoss,
      unmeasuredLosses: rows.length - measured.length,
      lossPercent: purchaseWeight > 0 ? (weightLoss / purchaseWeight) * 100 : 0,
    }
  }
  const allWeightLossDetails = (weightLossData?.details || []).filter((row: any) => !isWeightLossFormulaRow(row))
  const weightLossDetails = allWeightLossDetails.filter((row: any) => matchesChickenType(chickenTypeFilter, row))
  const weightLossChannels = chickenTypeFilter === 'all'
    ? (weightLossData?.byChannel || [])
    : [
        summarizeWeightLossChannel('vehicle_sales', 'Sales', weightLossDetails.filter((row: any) => row.channel === 'vehicle_sales')),
        summarizeWeightLossChannel('bulk_lots', 'Bulk lots', weightLossDetails.filter((row: any) => row.channel === 'bulk_lots')),
        summarizeWeightLossChannel('godown_inward', 'Godown Inward', weightLossDetails.filter((row: any) => row.channel === 'godown_inward')),
        summarizeWeightLossChannel('godown_sales', 'Godown Sales', weightLossDetails.filter((row: any) => row.channel === 'godown_sales')),
        summarizeWeightLossChannel('godown_mortality', 'Godown Mortality', weightLossDetails.filter((row: any) => row.channel === 'godown_mortality')),
      ]
  const weightLossSummary = chickenTypeFilter === 'all'
    ? (weightLossData?.summary || {})
    : {
        totalLoss: weightLossChannels.reduce((sum: number, c: any) => sum + n(c.weightLoss), 0),
        totalBirds: weightLossChannels.reduce((sum: number, c: any) => sum + n(c.birds), 0),
        totalPurchaseWeight: weightLossChannels.reduce((sum: number, c: any) => sum + n(c.purchaseWeight), 0),
        totalRecordedWeight: weightLossChannels.reduce((sum: number, c: any) => sum + n(c.recordedWeight), 0),
        lossPercent: 0,
        vehicleSalesLoss: n(weightLossChannels.find((c: any) => c.key === 'vehicle_sales')?.weightLoss),
        godownInwardLoss: n(weightLossChannels.find((c: any) => c.key === 'godown_inward')?.weightLoss),
        godownSalesLoss: n(weightLossChannels.find((c: any) => c.key === 'godown_sales')?.weightLoss),
        godownMortalityLoss: n(weightLossChannels.find((c: any) => c.key === 'godown_mortality')?.weightLoss),
        godownWeightLoss: 0,
        godownWeightLossCost: 0,
        godownWeightLossPercent: 0,
      }
  if (chickenTypeFilter !== 'all') {
    weightLossSummary.lossPercent = n(weightLossSummary.totalPurchaseWeight) > 0
      ? (n(weightLossSummary.totalLoss) / n(weightLossSummary.totalPurchaseWeight)) * 100
      : 0
  }
  const weightLossPieData = weightLossChannels
    .map((c: any) => ({ name: c.label || c.key, value: n(c.weightLoss) }))
    .filter((d: any) => d.value > 0)

  const mortalityRows = filterMortalityRows(Array.isArray(mortalityData) ? mortalityData : mortalityData?.records || [])
    .map((record: any) => ({ ...record, birdType: rowBirdType(record) }))
    .filter((record: any) => matchesChickenType(chickenTypeFilter, record))
  const getMortalityFieldValue = (row: any, keys: string[]) => {
    for (const key of keys) {
      const value = row?.[key]
      if (value === null || value === undefined || value === '') continue
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
    return 0
  }
  const mortalityAmountOf = (record: any) => {
    const amount = getMortalityFieldValue(record, ['amount', 'mortalityDeduction', 'mortalityAmount', 'deductionAmount'])
    if (amount > 0) return amount
    const weight = getMortalityFieldValue(record, ['weightOfDeadBirds', 'mortalityWeight', 'deadWeight', 'totalMortalityWeight'])
    const rate = getMortalityFieldValue(record, ['ratePerKg', 'rate', 'unitPrice'])
    return weight > 0 && rate > 0 ? weight * rate : 0
  }
  const mortalitySummary = {
    totalOrders: mortalityRows.length,
    totalMortalityWeight: mortalityRows.reduce((sum: number, record: any) => sum + getMortalityFieldValue(record, ['weightOfDeadBirds', 'mortalityWeight', 'deadWeight', 'totalMortalityWeight']), 0),
    totalMortalityDeduction: mortalityRows.reduce((sum: number, record: any) => sum + mortalityAmountOf(record), 0),
    averageMortalityPerOrder: mortalityRows.length > 0
      ? mortalityRows.reduce((sum: number, record: any) => sum + mortalityAmountOf(record), 0) / mortalityRows.length
      : 0,
  }

  const stockByType = Array.isArray(stockData?.godown?.byType) ? stockData.godown.byType : []
  const selectedStockType = chickenTypeFilter === 'all'
    ? null
    : stockByType.find((row: any) => normalizeBirdTypeUi(row.birdType) === chickenTypeFilter)
  const stockView = selectedStockType
    ? {
        currentStock: n(selectedStockType.birds),
        currentWeight: n(selectedStockType.weight),
        currentValue: n(selectedStockType.value),
      }
    : {
        currentStock: n(stockData?.godown?.currentStock),
        currentWeight: n(stockData?.godown?.currentWeight),
        currentValue: n(stockData?.godown?.currentValue),
      }
  const godownInwardValue = n(stockData?.godown?.totalInwardValue)
  const godownInwardWeight = n(stockData?.godown?.totalInwardWeight)
  const godownCurrentWeight = n(stockView.currentWeight)
  const godownStockFromQty = selectedStockType
    ? n(selectedStockType.value)
    : (godownInwardWeight > 0 ? (godownCurrentWeight * godownInwardValue) / godownInwardWeight : 0)
  const godownLiveValue = n(stockView.currentValue) || godownStockFromQty
  const vehicleStock = n(profitLossData?.summary?.vehicleStock)
  const availableStock = godownLiveValue > 0
    ? godownLiveValue + vehicleStock
    : n(profitLossData?.summary?.availableStock)
  const openingStock = n(profitLossData?.summary?.openingStock)
  const vehicleCogs = n(profitLossData?.summary?.vehicleCogs)
  const godownCogs = n(profitLossData?.summary?.godownCogs)
  const cogs = n(profitLossData?.summary?.cogs) > 0
    ? n(profitLossData?.summary?.cogs)
    : Math.round((vehicleCogs + godownCogs) * 100) / 100

  const plSummary = (() => {
    if (!profitLossData && !salesData && !godownSalesData && !purchaseData && !stockData && !mortalityData && !expenseData) return null
    const typeFiltered = chickenTypeFilter !== 'all'
    const poultryRev = typeFiltered ? vehicleRevenue : Math.max(n(profitLossData?.summary?.poultryRevenue), vehicleRevenue)
    const godownRev = typeFiltered ? godownRevenue : Math.max(n(profitLossData?.summary?.godownRevenue), godownRevenue)
    const totalRevenue = poultryRev + godownRev
    const totalPurchase = typeFiltered
      ? purchaseSummary.totalAmount
      : (n(profitLossData?.summary?.totalPurchase) > 0 ? n(profitLossData.summary.totalPurchase) : purchaseSummary.totalAmount)
    const totalMortality = typeFiltered
      ? mortalitySummary.totalMortalityDeduction
      : (n(profitLossData?.summary?.totalMortality) > 0 ? n(profitLossData.summary.totalMortality) : mortalitySummary.totalMortalityDeduction)
    const totalExpenses = n(profitLossData?.summary?.totalExpenses) > 0
      ? n(profitLossData?.summary?.totalExpenses)
      : n(expenseData?.summary?.totalExpenses)
    const filteredCogs = typeFiltered ? totalPurchase : cogs
    const netProfit = totalRevenue - filteredCogs - totalExpenses
    return {
      ...(profitLossData?.summary || {}),
      totalRevenue,
      poultryRevenue: poultryRev,
      godownRevenue: godownRev,
      openingStock,
      availableStock,
      godownStock: n(profitLossData?.summary?.godownStock),
      vehicleStock: n(profitLossData?.summary?.vehicleStock),
      godownBirds: typeFiltered ? n(stockView.currentStock) : (n(profitLossData?.summary?.godownBirds) || n(stockData?.godown?.currentStock)),
      godownWeightKg: typeFiltered ? n(stockView.currentWeight) : (n(profitLossData?.summary?.godownWeightKg) || n(stockData?.godown?.currentWeight)),
      vehicleBirds: n(profitLossData?.summary?.vehicleBirds),
      vehicleWeightKg: n(profitLossData?.summary?.vehicleWeightKg),
      vehicleCogs,
      godownCogs,
      cogs: filteredCogs,
      totalCost: totalPurchase,
      totalPurchase,
      totalMortality,
      totalExpenses,
      netProfit,
      profitMargin: totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0,
    }
  })()

  // Godown Sales: payment status distribution for pie
  const godownSalesStatusCounts = (godownSalesRows || []).reduce(
    (acc: Record<string, number>, s: any) => {
      const st = normalizeStatus(s.paymentStatus || s.status)
      if (st === 'paid') acc.paid++
      else if (st === 'partial') acc.partial++
      else acc.pending++
      return acc
    },
    { paid: 0, partial: 0, pending: 0 }
  )
  const godownSalesPieData = [
    { name: 'Paid', value: godownSalesStatusCounts.paid },
    { name: 'Partial', value: godownSalesStatusCounts.partial },
    { name: 'Pending', value: godownSalesStatusCounts.pending },
  ].filter(d => d.value > 0)

  // Mortality: bar (birds died per date) + pie (top dates by birds died)
  const mortalityByDateMap = mortalityRows.reduce((acc: Record<string, number>, record: any) => {
    const date = formatDate(record.purchaseDate || record.mortalityDate || record.createdAt || '')
    const birds = getMortalityFieldValue(record, ['numberOfBirdsDied', 'mortalityBirds', 'birdsDied', 'deadBirds', 'totalBirdsDied'])
    if (!acc[date]) acc[date] = 0
    acc[date] += birds
    return acc
  }, {} as Record<string, number>)
  const mortalityBarData = Object.entries(mortalityByDateMap)
    .map(([date, birds]) => ({ name: date, value: birds }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10)
  const mortalityPieData = mortalityBarData.slice(0, 6)

  // Stock Type: bar (stock level per item) + pie (by type)
  const inventoryBarData = (stockData?.inventory || []).map((item: any) => ({
    name: (item.name || item.itemName || 'Unknown').slice(0, 12),
    value: item.currentStockLevel ?? 0,
  })).filter((d: any) => d.value > 0).slice(0, 10)
  const inventoryByTypeMap = (stockData?.inventory || []).reduce((acc: Record<string, number>, item: any) => {
    const type = item.type || item.itemType || 'Other'
    if (!acc[type]) acc[type] = 0
    acc[type] += item.currentStockLevel ?? 0
    return acc
  }, {} as Record<string, number>)
  const inventoryPieData = (Object.entries(inventoryByTypeMap) as [string, number][])
    .map(([name, value]) => ({ name, value }))
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value)

  // Outstanding: bar (outstanding by retailer) + pie (outstanding vs overpaid)
  const outstandingBarData = (outstandingData?.data || []).slice(0, 10).map((r: any) => ({
    name: (r.name || 'Unknown').slice(0, 12),
    value: r.outstanding || 0,
  }))
  const outstandingPieData = [
    { name: 'Outstanding', value: outstandingData?.summary?.totalOutstanding || 0 },
    { name: 'Overpaid', value: outstandingData?.summary?.totalOverpaid || 0 },
  ].filter(d => d.value > 0)

  // Farm-wise: pie (cost by farm, top 6)
  const farmPieData = (farmReport?.farms || []).slice(0, 6).map((farm: any) => ({
    name: (farm.farmerName || 'Unknown').slice(0, 12),
    value: farm.totalCost || 0,
  }))
  const purchaseTypeTotals = typeBreakdown(
    purchaseRows,
    (p) => n(p.totalBirds || p.numberOfBirds),
    (p) => n(p.totalWeight || p.quantity),
    (p) => n(p.netAmount || p.totalAmount),
  )
  const salesTypeTotals = typeBreakdown(
    salesRows,
    (s) => n(s.totalBirds || s.numberOfBirds),
    (s) => n(s.totalWeight || s.quantity),
    (s) => n(s.netAmount || s.totalAmount),
  )
  const inwardTypeTotals = typeBreakdown(
    godownInwardRows,
    (e) => n(e.birds || e.numberOfBirds),
    (e) => n(e.weight || e.actualWeight || e.totalWeight),
    (e) => n(e.amount || e.totalAmount),
  )
  const godownSalesTypeTotals = typeBreakdown(
    godownSalesRows,
    (s) => n(s.numberOfBirds || s.totalBirds),
    (s) => n(s.totalWeight),
    (s) => n(s.totalAmount),
  )

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6 overflow-hidden min-w-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Reports</h1>
          <p className="text-muted-foreground text-sm sm:text-base">Comprehensive business analytics</p>
        </div>

        <Card className="overflow-hidden min-w-0">
          <CardHeader className="px-3 sm:px-6"><CardTitle className="text-base sm:text-lg">Date Range</CardTitle></CardHeader>
          <CardContent className="px-3 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium mb-2 block">Start Date</label>
                <DatePicker value={startDate} onChange={setStartDate} placeholder="Start" />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium mb-2 block">End Date</label>
                <DatePicker value={endDate} onChange={setEndDate} placeholder="End" />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium mb-2 block">Chicken Type</label>
                <Select value={chickenTypeFilter} onValueChange={setChickenTypeFilter}>
                  <SelectTrigger className={`w-full ${chickenTypeFilter === 'all' ? '' : birdTypeTone(chickenTypeFilter).trigger}`}>
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All chicken types</SelectItem>
                    {BIRD_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        <BirdTypeOption value={type.value} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2 sm:mt-7">
                <Button onClick={generateAllReports} className="flex-1 sm:flex-none">Generate</Button>
                <Button variant="outline" onClick={downloadAllPDF} className="flex-1 sm:flex-none"><FileText className="mr-2" size={16} />PDF</Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button variant={viewMode === 'table' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('table')}>
            <TableIcon className="mr-2" size={16} />Table
          </Button>
          <Button variant={viewMode === 'chart' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('chart')}>
            <BarChart3 className="mr-2" size={16} />Chart
          </Button>
          <Button variant={viewMode === 'pie' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('pie')}>
            <PieChartIcon className="mr-2" size={16} />Pie
          </Button>
        </div>

        <Tabs defaultValue="profitloss" className="min-w-0 overflow-hidden">
          <TabsList className="grid grid-cols-5 w-full gap-1 h-auto p-1 2xl:flex 2xl:flex-nowrap 2xl:overflow-x-auto">
            <TabsTrigger value="profitloss" className="truncate text-xs sm:text-sm 2xl:shrink-0">P&L</TabsTrigger>
            <TabsTrigger value="purchases" className="truncate text-xs sm:text-sm 2xl:shrink-0">Purchases</TabsTrigger>
            <TabsTrigger value="godowninward" className="truncate text-xs sm:text-sm 2xl:shrink-0">Godown Inward</TabsTrigger>
            <TabsTrigger value="weightloss" className="truncate text-xs sm:text-sm 2xl:shrink-0">Weight Loss</TabsTrigger>
            <TabsTrigger value="godownsales" className="truncate text-xs sm:text-sm 2xl:shrink-0">Godown Sales</TabsTrigger>
            <TabsTrigger value="mortality" className="truncate text-xs sm:text-sm 2xl:shrink-0">Mortality</TabsTrigger>
            
            <TabsTrigger value="stock" className="truncate text-xs sm:text-sm 2xl:shrink-0">Stock Type</TabsTrigger>
            <TabsTrigger value="sales" className="truncate text-xs sm:text-sm 2xl:shrink-0">Sales</TabsTrigger>
            <TabsTrigger value="expenses" className="truncate text-xs sm:text-sm 2xl:shrink-0">Expenses</TabsTrigger>
            <TabsTrigger value="customer" className="truncate text-xs sm:text-sm 2xl:shrink-0">Customer-wise</TabsTrigger>
            <TabsTrigger value="farm" className="truncate text-xs sm:text-sm 2xl:shrink-0">Farm-wise</TabsTrigger>
            
            <TabsTrigger value="outstanding" className="truncate text-xs sm:text-sm 2xl:shrink-0">Outstanding</TabsTrigger>
          </TabsList>

          {/* Profit & Loss */}
          <TabsContent value="profitloss">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Profit & Loss Statement</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => plSummary && downloadCSV([plSummary], 'pl')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {loading ? <p className="text-center py-8">Loading...</p> : !plSummary ? (
                  <p className="text-center py-8 text-muted-foreground">Select dates and generate</p>
                ) : (
                  <div className="space-y-6">
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Net Profit = Total Revenue − COGS − Expenses. Available Stock is remaining inventory at cost and is not deducted from profit. Godown weight-loss cost is shown separately and is not added to COGS again.
                      {chickenTypeFilter !== 'all' ? ` Showing ${birdTypeLabel(chickenTypeFilter)} sales and purchases. Expenses stay shop-wide.` : ''}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><TrendingUp size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Revenue</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-green-600 whitespace-nowrap">₹{plSummary.totalRevenue.toFixed(2)}</p>
                        <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 leading-snug">
                          Vehicle ₹{(plSummary.poultryRevenue ?? 0).toFixed(2)} + Godown ₹{(plSummary.godownRevenue ?? 0).toFixed(2)}
                        </p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-teal-50"><Package size={16} className="text-teal-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Available Stock</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-teal-600 whitespace-nowrap">₹{plSummary.availableStock.toFixed(2)}</p>
                        <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 leading-snug">
                          Godown {Number(stockData?.godown?.currentStock ?? plSummary.godownBirds ?? 0).toLocaleString()} birds / {(Number(stockData?.godown?.currentWeight ?? plSummary.godownWeightKg ?? 0)).toFixed(2)} kg
                          {` · Vehicle ${Number(plSummary.vehicleBirds ?? 0).toLocaleString()} birds / ${Number(plSummary.vehicleWeightKg ?? 0).toFixed(2)} kg. Mortality out of stock. Opening ₹${plSummary.openingStock.toFixed(2)}`}
                        </p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><TrendingDown size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Purchase</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">₹{plSummary.totalPurchase.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-rose-50"><Calculator size={16} className="text-rose-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">COGS</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-rose-600 whitespace-nowrap">₹{plSummary.cogs.toFixed(2)}</p>
                        <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 leading-snug">
                          Vehicle (sold kg × attached purchase bill rate) ₹{(plSummary.vehicleCogs ?? 0).toFixed(2)} + Godown (inward rate) ₹{(plSummary.godownCogs ?? 0).toFixed(2)}
                        </p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><Receipt size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Expenses</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-orange-600 whitespace-nowrap">₹{plSummary.totalExpenses.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><Wallet size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Net Profit</p>
                        </div>
                        <p className={`text-lg sm:text-2xl font-bold whitespace-nowrap ${plSummary.netProfit >= 0 ? 'text-blue-600' : 'text-red-600'}`}>₹{plSummary.netProfit.toFixed(2)}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Godown opening</p>
                        <p className="font-semibold">{n(plSummary.godownOpeningWeight).toFixed(2)} kg</p>
                        <p className="text-xs text-muted-foreground">₹{n(plSummary.godownOpeningValue).toFixed(2)}</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Godown inward</p>
                        <p className="font-semibold">{n(plSummary.godownInwardWeight).toFixed(2)} kg</p>
                        <p className="text-xs text-muted-foreground">₹{n(plSummary.godownInwardValue).toFixed(2)}</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Godown sold</p>
                        <p className="font-semibold">{n(plSummary.godownSoldWeight).toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Godown closing</p>
                        <p className="font-semibold">{n(plSummary.godownClosingWeight).toFixed(2)} kg</p>
                        <p className="text-xs text-muted-foreground">₹{n(plSummary.godownClosingValue).toFixed(2)}</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Weight loss</p>
                        <p className="font-semibold text-amber-700">{n(plSummary.godownWeightLossKg).toFixed(2)} kg</p>
                        <p className="text-xs text-muted-foreground">{n(plSummary.godownWeightLossPercent).toFixed(2)}% of opening + inward</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Average cost rate</p>
                        <p className="font-semibold">₹{n(plSummary.godownAverageRate).toFixed(2)}/kg</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">Weight-loss cost</p>
                        <p className="font-semibold">₹{n(plSummary.godownWeightLossCost).toFixed(2)}</p>
                      </div>
                      <div className="p-3 border rounded">
                        <p className="text-xs text-muted-foreground">COGS rate check</p>
                        <p className="font-semibold">₹{n(plSummary.godownRate).toFixed(2)}/kg</p>
                        <p className="text-xs text-muted-foreground">Used for godown COGS, not added to weight-loss cost</p>
                      </div>
                    </div>
                    {plSummary.godownReconciliationFlagged ? (
                      <p className="text-xs text-amber-700">
                        {plSummary.godownReconciliationNote || 'Stock reconciliation needs a check.'}
                        {n(plSummary.godownDiscrepancyKg) !== 0 ? ` Difference ${n(plSummary.godownDiscrepancyKg).toFixed(2)} kg.` : ''}
                      </p>
                    ) : null}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={[
                          { name: 'Revenue', value: plSummary.totalRevenue },
                          { name: 'COGS', value: plSummary.cogs },
                          { name: 'Expenses', value: plSummary.totalExpenses },
                          { name: 'Net Profit', value: plSummary.netProfit },
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="value" fill="#8884d8" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={[
                            { name: 'Revenue', value: Math.max(0, plSummary.totalRevenue) },
                            { name: 'COGS', value: Math.max(0, plSummary.cogs) },
                            { name: 'Expenses', value: Math.max(0, plSummary.totalExpenses) },
                          ]} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {[0, 1, 2].map((_, index) => <Cell key={index} fill={COLORS[index]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Purchases Report */}
          <TabsContent value="purchases">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Purchase Report</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => purchaseRows.length && downloadCSV(purchaseRows.map((p: any) => ({ ...p, chickenType: birdTypeLabel(rowBirdType(p)) })), 'purchases')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!purchaseData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><ShoppingCart size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Orders</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{purchaseSummary.totalOrders}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-cyan-50"><Bird size={16} className="text-cyan-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Birds</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{purchaseSummary.totalBirds}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-indigo-50"><Weight size={16} className="text-indigo-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Weight</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{purchaseSummary.totalWeight.toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><IndianRupee size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Amount</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{purchaseSummary.totalAmount.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><CheckCircle size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Paid Orders</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-green-600 whitespace-nowrap">{purchaseSummary.totalPaid}</p>
                      </div>
                    </div>
                    {chickenTypeFilter === 'all' && <ChickenTypeBreakdown rows={purchaseTypeTotals} />}
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[1100px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Order #</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Supplier</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Birds</TableHead>
                              <TableHead className="text-right">Weight</TableHead>
                              <TableHead className="text-right">Rate/KG</TableHead>
                              <TableHead className="text-right">Amount</TableHead>
                              <TableHead className="text-right">Paid Amount</TableHead>
                              <TableHead className="text-right">Balance</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {purchaseRows.map((purchase: any) => {
                              const amount = parseFloat(purchase.netAmount || purchase.totalAmount || 0)
                              const paid = parseFloat(purchase.totalPaymentMade || 0)
                              const balance = purchase.balanceAmount != null && purchase.balanceAmount !== ''
                                ? parseFloat(purchase.balanceAmount)
                                : Math.max(0, amount - paid)
                              return (
                              <TableRow key={purchase.id}>
                                <TableCell>{purchase.orderNumber}</TableCell>
                                <TableCell>{new Date(purchase.orderDate).toLocaleDateString()}</TableCell>
                                <TableCell>{purchase.supplierName}</TableCell>
                                <TableCell><BirdTypeBadge value={rowBirdType(purchase)} /></TableCell>
                                <TableCell className="text-right">{purchase.numberOfBirds || purchase.totalBirds || 0}</TableCell>
                                <TableCell className="text-right">{((parseFloat(purchase.totalWeight) || parseFloat(purchase.quantity) || 0)).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">₹{parseFloat(purchase.ratePerKg || 0).toFixed(2)}</TableCell>
                                <TableCell className="text-right">₹{amount.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-green-700">₹{paid.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-red-600">₹{balance.toFixed(2)}</TableCell>
                                <TableCell>
                                  <span className={`px-2 py-1 rounded text-xs ${purchase.purchasePaymentStatus === 'paid' ? 'bg-green-100 text-green-800' :
                                      purchase.purchasePaymentStatus === 'partial' ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-red-100 text-red-800'
                                    }`}>
                                    {purchase.purchasePaymentStatus}
                                  </span>
                                </TableCell>
                              </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={[
                          { name: 'Paid', value: purchaseSummary.totalPaid },
                          { name: 'Partial', value: purchaseSummary.totalPartial },
                          { name: 'Pending', value: purchaseSummary.totalPending },
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="value" fill="#8884d8" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={[
                            { name: 'Paid', value: purchaseSummary.totalPaid },
                            { name: 'Partial', value: purchaseSummary.totalPartial },
                            { name: 'Pending', value: purchaseSummary.totalPending },
                          ]} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {[0, 1, 2].map((_, index) => <Cell key={index} fill={COLORS[index]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Sales Report — vehicle sales only; godown is on Godown Sales tab */}
          <TabsContent value="sales">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Sales Report</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => salesRows.length && downloadCSV(salesRows.map((s: any) => ({ ...s, chickenType: birdTypeLabel(rowBirdType(s)) })), 'sales')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!salesData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><BarChart3 size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Sales</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{salesSummary.totalSales}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-cyan-50"><Bird size={16} className="text-cyan-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Birds</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{salesSummary.totalBirds}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-indigo-50"><Weight size={16} className="text-indigo-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Weight</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{salesSummary.totalWeight.toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><IndianRupee size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Revenue</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{salesSummary.totalRevenue.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><MinusCircle size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Deductions</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">₹{salesSummary.totalDeductions.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><AlertTriangle size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Wt Shortage (kg)</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-orange-600 whitespace-nowrap">{salesSummary.totalWeightShortageKg.toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><CheckCircle size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Paid Orders</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-green-600 whitespace-nowrap">{salesSummary.totalPaid}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><Clock size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Pending Orders</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">{salesSummary.totalPending}</p>
                      </div>
                    </div>
                    {chickenTypeFilter === 'all' && <ChickenTypeBreakdown rows={salesTypeTotals} />}
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[1220px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Bill No</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Customer</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Birds</TableHead>
                              <TableHead className="text-right">Weight</TableHead>
                              <TableHead className="text-right">Rate/KG</TableHead>
                              <TableHead className="text-right">Amount</TableHead>
                              <TableHead className="text-right">Paid Amount</TableHead>
                              <TableHead className="text-right">Balance</TableHead>
                              <TableHead className="text-right">Total Amount</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {salesRows.map((sale: any) => {
                              const amount = parseFloat(sale.netAmount || sale.totalAmount || 0)
                              const paid = parseFloat(sale.amountReceived || 0)
                              const totalAmount = parseFloat(sale.totalAmount || sale.grossAmount || amount || 0)
                              return (
                              <TableRow key={sale.id}>
                                <TableCell>{sale.invoiceNumber}</TableCell>
                                <TableCell>{new Date(sale.saleDate).toLocaleDateString()}</TableCell>
                                <TableCell>{sale.customerName}</TableCell>
                                <TableCell><BirdTypeBadge value={rowBirdType(sale)} /></TableCell>
                                <TableCell className="text-right">{sale.totalBirds || sale.numberOfBirds || 0}</TableCell>
                                <TableCell className="text-right">{((parseFloat(sale.totalWeight) || parseFloat(sale.quantity) || 0)).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">₹{parseFloat(sale.unitPrice || 0).toFixed(2)}</TableCell>
                                <TableCell className="text-right">₹{amount.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-green-700">₹{paid.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-red-600">₹{Math.max(0, amount - paid).toFixed(2)}</TableCell>
                                <TableCell className="text-right font-medium">₹{totalAmount.toFixed(2)}</TableCell>
                                <TableCell>
                                  <span className={`px-2 py-1 rounded text-xs ${sale.paymentStatus === 'paid' ? 'bg-green-100 text-green-800' :
                                      sale.paymentStatus === 'partial' ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-red-100 text-red-800'
                                    }`}>
                                    {sale.paymentStatus}
                                  </span>
                                </TableCell>
                              </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={[
                          { name: 'Paid', value: salesSummary.totalPaid },
                          { name: 'Partial', value: salesSummary.totalPartial },
                          { name: 'Pending', value: salesSummary.totalPending },
                        ]}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="value" fill="#00C49F" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={[
                            { name: 'Paid', value: salesSummary.totalPaid },
                            { name: 'Partial', value: salesSummary.totalPartial },
                            { name: 'Pending', value: salesSummary.totalPending },
                          ]} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {[0, 1, 2].map((_, index) => <Cell key={index} fill={COLORS[index]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Godown Inward Report */}
          <TabsContent value="godowninward">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Godown Inward Report</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => godownInwardRows.length && downloadCSV(godownInwardRows.map((e: any) => ({ ...e, chickenType: birdTypeLabel(rowBirdType(e)) })), 'godown-inward')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!godownInwardData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><PackagePlus size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Entries</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{godownInwardSummary.totalEntries}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-cyan-50"><Bird size={16} className="text-cyan-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Birds</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{godownInwardSummary.totalBirds}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-indigo-50"><Weight size={16} className="text-indigo-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Weight</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{godownInwardSummary.totalWeight.toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><IndianRupee size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Amount</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{godownInwardSummary.totalAmount.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><TrendingDown size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Weight Loss</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">{godownInwardSummary.totalWeightLoss.toFixed(2)} kg</p>
                      </div>
                    </div>
                    {chickenTypeFilter === 'all' && <ChickenTypeBreakdown rows={inwardTypeTotals} />}
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[1100px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Inward No</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Supplier</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Birds</TableHead>
                              <TableHead className="text-right">Weight</TableHead>
                              <TableHead className="text-right">Rate/KG</TableHead>
                              <TableHead className="text-right">Amount</TableHead>
                              <TableHead className="text-right">Paid Amount</TableHead>
                              <TableHead className="text-right">Weight Loss</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {godownInwardRows.map((entry: any) => (
                              <TableRow key={entry.id}>
                                <TableCell className="font-mono">{entry.inwardNo || '-'}</TableCell>
                                <TableCell>{entry.entryDate ? new Date(entry.entryDate).toLocaleDateString() : '-'}</TableCell>
                                <TableCell>{entry.supplierName || '-'}</TableCell>
                                <TableCell><BirdTypeBadge value={rowBirdType(entry)} /></TableCell>
                                <TableCell className="text-right">{entry.birds || entry.numberOfBirds || 0}</TableCell>
                                <TableCell className="text-right">{n(entry.weight || entry.actualWeight || entry.totalWeight).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">₹{n(entry.ratePerKg).toFixed(2)}</TableCell>
                                <TableCell className="text-right">₹{n(entry.amount || entry.totalAmount).toFixed(2)}</TableCell>
                                <TableCell className="text-right text-green-700">₹{n(entry.paidAmount).toFixed(2)}</TableCell>
                                <TableCell className="text-right text-orange-600">{n(entry.weightLoss).toFixed(2)} kg</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={godownInwardRows.slice(0, 10).map((e: any) => ({ name: e.inwardNo || 'Inward', weight: n(e.weight || e.actualWeight || e.totalWeight), loss: n(e.weightLoss) }))}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="weight" fill="#8884d8" name="Weight (kg)" />
                          <Bar dataKey="loss" fill="#FF8042" name="Weight Loss (kg)" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && godownInwardRows.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={[
                            { name: 'Net Weight', value: Math.max(0, godownInwardSummary.totalWeight - godownInwardSummary.totalWeightLoss) },
                            { name: 'Weight Loss', value: godownInwardSummary.totalWeightLoss },
                          ].filter(d => d.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {[0, 1].map((_, index) => <Cell key={index} fill={COLORS[index]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Weight Loss Report */}
          <TabsContent value="weightloss">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Weight Loss Report — Total & Part-wise</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => weightLossDetails.length && downloadCSV(weightLossDetails.map((r: any) => ({ ...r, chickenType: birdTypeLabel(rowBirdType(r)) })), 'weight-loss')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!weightLossData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><Scale size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Weight Loss</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">{n(weightLossSummary.totalLoss).toFixed(2)} kg</p>
                        <p className="text-[10px] text-muted-foreground">{n(weightLossSummary.lossPercent).toFixed(2)}% of from-weight</p>
                        <p className="text-[10px] text-muted-foreground mt-1">Godown stock loss {n(weightLossSummary.godownWeightLoss).toFixed(2)} kg · ₹{n(weightLossSummary.godownWeightLossCost).toFixed(2)} · {n(weightLossSummary.godownWeightLossPercent).toFixed(2)}%</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><ShoppingCart size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Sales</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-orange-600 whitespace-nowrap">{n(weightLossSummary.vehicleSalesLoss).toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-amber-50"><PackagePlus size={16} className="text-amber-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Godown Inward</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-amber-600 whitespace-nowrap">{n(weightLossSummary.godownInwardLoss).toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-yellow-50"><Package size={16} className="text-yellow-700" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Godown Sales</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-yellow-700 whitespace-nowrap">{n(weightLossSummary.godownSalesLoss).toFixed(2)} kg</p>
                      </div>
                    </div>

                    {viewMode === 'table' && (
                      <>
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Part</TableHead>
                                <TableHead className="text-right">Documents</TableHead>
                                <TableHead className="text-right">Birds</TableHead>
                                <TableHead className="text-right">From Weight</TableHead>
                                <TableHead className="text-right">Recorded Weight</TableHead>
                                <TableHead className="text-right">Weight Loss</TableHead>
                                <TableHead className="text-right">Loss %</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {weightLossChannels.map((c: any) => (
                                <TableRow key={c.key}>
                                  <TableCell className="font-medium">{c.label}</TableCell>
                                  <TableCell className="text-right">{c.documents || 0}</TableCell>
                                  <TableCell className="text-right">{c.birds || 0}</TableCell>
                                  <TableCell className="text-right">{n(c.purchaseWeight).toFixed(2)} kg</TableCell>
                                  <TableCell className="text-right">{n(c.recordedWeight).toFixed(2)} kg</TableCell>
                                  <TableCell className="text-right text-orange-600 font-medium">
                                    {n(c.weightLoss).toFixed(2)} kg
                                    {c.unmeasuredLosses > 0 ? ` (${c.unmeasuredLosses} not weighed)` : ""}
                                  </TableCell>
                                  <TableCell className="text-right">{n(c.lossPercent).toFixed(2)}%</TableCell>
                                </TableRow>
                              ))}
                              <TableRow className="font-semibold bg-muted/50">
                                <TableCell>Total</TableCell>
                                <TableCell className="text-right">{weightLossChannels.reduce((s: number, c: any) => s + n(c.documents), 0)}</TableCell>
                                <TableCell className="text-right">{n(weightLossSummary.totalBirds)}</TableCell>
                                <TableCell className="text-right">{n(weightLossSummary.totalPurchaseWeight).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">{n(weightLossSummary.totalRecordedWeight).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right text-red-600">{n(weightLossSummary.totalLoss).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">{n(weightLossSummary.lossPercent).toFixed(2)}%</TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        </div>
                        <div className="overflow-x-auto">
                          <p className="text-sm font-medium mb-2">Part-wise documents</p>
                          <Table className="min-w-[1100px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Part</TableHead>
                                <TableHead>Document No</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Party</TableHead>
                                <TableHead>Purchase Bill</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead className="text-right">Birds</TableHead>
                                <TableHead className="text-right">From Weight</TableHead>
                                <TableHead className="text-right">Recorded Weight</TableHead>
                                <TableHead className="text-right">Weight Loss</TableHead>
                                <TableHead className="text-right">Loss %</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {weightLossDetails.length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={11} className="text-center text-muted-foreground">No documents in this date range</TableCell>
                                </TableRow>
                              ) : weightLossDetails.filter((row: any) => !isWeightLossFormulaRow(row)).map((row: any, idx: number) => (
                                <TableRow key={`${row.channel}-${row.documentNo}-${idx}`}>
                                  <TableCell>{row.channelLabel}</TableCell>
                                  <TableCell className="font-mono">{row.documentNo}</TableCell>
                                  <TableCell>{row.date ? new Date(row.date).toLocaleDateString() : '-'}</TableCell>
                                  <TableCell>{row.party || '-'}</TableCell>
                                  <TableCell>{row.purchaseBillNo || '-'}</TableCell>
                                  <TableCell><BirdTypeBadge value={rowBirdType(row)} /></TableCell>
                                  <TableCell className="text-right">{row.birds || 0}</TableCell>
                                  <TableCell className="text-right">{n(row.purchaseWeight).toFixed(2)} kg</TableCell>
                                  <TableCell className="text-right">{row.recordedWeight == null ? "—" : `${n(row.recordedWeight).toFixed(2)} kg`}</TableCell>
                                  <TableCell className="text-right text-orange-600">{row.weightLoss == null ? "—" : `${n(row.weightLoss).toFixed(2)} kg`}</TableCell>
                                  <TableCell className="text-right">{row.lossPercent == null ? "—" : `${n(row.lossPercent).toFixed(2)}%`}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </>
                    )}

                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                        <ResponsiveContainer width="100%" height={300}>
                          <BarChart data={weightLossChannels.map((c: any) => ({ name: c.label, loss: n(c.weightLoss) }))}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" />
                            <YAxis />
                            <Tooltip />
                            <Bar dataKey="loss" fill="#FF8042" name="Weight Loss (kg)" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {viewMode === 'pie' && (
                      <div className="w-full min-w-0 overflow-hidden">
                        <ResponsiveContainer width="100%" height={300}>
                          <PieChart>
                            <Pie data={weightLossPieData.length ? weightLossPieData : [{ name: 'No Loss', value: 1 }]} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                              {(weightLossPieData.length ? weightLossPieData : [{ name: 'No Loss' }]).map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                            </Pie>
                            <Tooltip />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Godown Sales Report */}
          <TabsContent value="godownsales">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Godown Sales Report</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => godownSalesRows.length && downloadCSV(godownSalesRows.map((s: any) => ({ ...s, chickenType: birdTypeLabel(rowBirdType(s)) })), 'godown-sales')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!godownSalesData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><Package size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Sales</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{godownSalesSummary.totalSales}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><IndianRupee size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Amount</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{godownSalesSummary.totalAmount.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-cyan-50"><Bird size={16} className="text-cyan-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Birds</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{godownSalesSummary.totalBirds}</p>
                      </div>
                    </div>
                    {chickenTypeFilter === 'all' && <ChickenTypeBreakdown rows={godownSalesTypeTotals} />}
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[1220px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Bill No</TableHead>
                              <TableHead>Date</TableHead>
                              <TableHead>Customer</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Birds</TableHead>
                              <TableHead className="text-right">Weight</TableHead>
                              <TableHead className="text-right">Rate/KG</TableHead>
                              <TableHead className="text-right">Amount</TableHead>
                              <TableHead className="text-right">Paid Amount</TableHead>
                              <TableHead className="text-right">Balance</TableHead>
                              <TableHead className="text-right">Total Amount</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {godownSalesRows.map((sale: any) => {
                              const totalAmount = parseFloat(sale.totalAmount || 0)
                              const paid = parseFloat(sale.amountReceived || 0)
                              return (
                              <TableRow key={sale.id}>
                                <TableCell className="font-mono">{sale.invoiceNumber || sale.saleNo || '-'}</TableCell>
                                <TableCell>{new Date(sale.saleDate).toLocaleDateString()}</TableCell>
                                <TableCell>{sale.customerName || '-'}</TableCell>
                                <TableCell><BirdTypeBadge value={rowBirdType(sale)} /></TableCell>
                                <TableCell className="text-right">{sale.numberOfBirds || 0}</TableCell>
                                <TableCell className="text-right">{parseFloat(sale.totalWeight || 0).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">₹{parseFloat(sale.ratePerKg || 0).toFixed(2)}</TableCell>
                                <TableCell className="text-right">₹{totalAmount.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-green-700">₹{paid.toFixed(2)}</TableCell>
                                <TableCell className="text-right text-red-600">₹{Math.max(0, totalAmount - paid).toFixed(2)}</TableCell>
                                <TableCell className="text-right font-medium">₹{totalAmount.toFixed(2)}</TableCell>
                                <TableCell><span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${sale.paymentStatus === 'paid' ? 'bg-green-100 text-green-800' : sale.paymentStatus === 'partial' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'}`}>{sale.paymentStatus || '-'}</span></TableCell>
                              </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={godownSalesRows.slice(0, 10)}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="saleNo" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="weightLoss" fill="#FF8042" name="Weight Loss (kg)" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && godownSalesPieData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={godownSalesPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {godownSalesPieData.map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Mortality Report */}
          <TabsContent value="mortality">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Mortality Report</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => mortalityRows.length && downloadCSV(mortalityRows.map((r: any) => ({ ...r, chickenType: birdTypeLabel(rowBirdType(r)) })), 'mortality')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!mortalityData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><Skull size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Orders with Mortality</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{mortalitySummary.totalOrders}</p>
                      </div>
                        <div className="p-3 sm:p-4 border rounded min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="p-1.5 rounded-md bg-orange-50"><Weight size={16} className="text-orange-600" /></div>
                            <p className="text-xs sm:text-sm text-muted-foreground">Total Mortality Weight</p>
                          </div>
                          <p className="text-lg sm:text-2xl font-bold text-orange-600 whitespace-nowrap">{mortalitySummary.totalMortalityWeight.toFixed(2)} kg</p>
                        </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-50"><IndianRupee size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Deduction</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">₹{mortalitySummary.totalMortalityDeduction.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><Calculator size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Average per Order</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{mortalitySummary.averageMortalityPerOrder.toFixed(2)}</p>
                      </div>
                    </div>
                    {viewMode === 'table' && mortalityRows.length > 0 && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[500px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Date</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Birds Died</TableHead>
                              <TableHead className="text-right">Weight (kg)</TableHead>
                              <TableHead>Amount</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {mortalityRows.map((record: any, i: number) => (
                              <TableRow key={i}>
                                <TableCell>{formatDate(record.purchaseDate || record.mortalityDate || record.createdAt || '')}</TableCell>
                                <TableCell><BirdTypeBadge value={rowBirdType(record)} /></TableCell>
                                <TableCell className="text-right">{getMortalityFieldValue(record, ['numberOfBirdsDied', 'mortalityBirds', 'birdsDied', 'deadBirds', 'totalBirdsDied'])}</TableCell>
                                <TableCell className="text-right">{getMortalityFieldValue(record, ['weightOfDeadBirds', 'mortalityWeight', 'deadWeight', 'totalMortalityWeight']).toFixed(2)} kg</TableCell>
                                <TableCell className="text-red-600">₹{mortalityAmountOf(record).toFixed(2)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {mortalityRows.length === 0 && (
                      <p className="text-center py-8 text-muted-foreground">No mortality data in selected period</p>
                    )}
                    {viewMode === 'chart' && mortalityBarData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={mortalityBarData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="value" fill="#FF8042" name="Birds Died" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && mortalityPieData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={mortalityPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {mortalityPieData.map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Available Stock */}
          <TabsContent value="stock">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Available Stock in Godown</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => {
                    if (!stockData) return
                    const summary = [
                      { Metric: 'Birds in Godown', Value: stockView.currentStock ?? 0 },
                      { Metric: 'Bird Weight (kg)', Value: (stockView.currentWeight ?? 0).toFixed(2) },
                      { Metric: 'Bird Value (Rs)', Value: godownStockFromQty.toFixed(2) },
                      ...stockByType.map((row: any) => ({
                        Metric: birdTypeLabel(row.birdType),
                        Value: `${row.birds || 0} birds / ${(n(row.weight)).toFixed(2)} kg`,
                      })),
                    ]
                    downloadCSV([...summary, ...(stockData.inventory || []).map((i: any) => ({ Metric: i.name || i.itemName, Value: `${i.currentStockLevel ?? 0} ${i.unit || 'pcs'}` }))], 'stock')
                  }}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!stockData ? <p className="text-center py-8 text-muted-foreground">Generate stock report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded bg-blue-50 dark:bg-blue-900/20 dark:border-blue-800/50 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-100 dark:bg-blue-800/40"><Package size={16} className="text-blue-600 dark:text-blue-300" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Birds in Godown</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-blue-600 dark:text-blue-300 whitespace-nowrap">{stockView.currentStock ?? 0}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded bg-indigo-50 dark:bg-indigo-900/20 dark:border-indigo-800/50 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-indigo-100 dark:bg-indigo-800/40"><Weight size={16} className="text-indigo-600 dark:text-indigo-300" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Bird Weight</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-indigo-600 dark:text-indigo-300 whitespace-nowrap">{(stockView.currentWeight ?? 0).toFixed(2)} kg</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded bg-teal-50 dark:bg-teal-900/20 dark:border-teal-800/50 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-teal-100 dark:bg-teal-800/40"><IndianRupee size={16} className="text-teal-600 dark:text-teal-300" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Bird Value</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-teal-600 dark:text-teal-300 whitespace-nowrap">₹{(n(stockView.currentValue) || godownStockFromQty).toFixed(2)}</p>
                      </div>
                    </div>

                    {chickenTypeFilter === 'all' && stockByType.some((row: any) => n(row.birds) > 0 || n(row.weight) > 0) && (
                      <div className="overflow-x-auto">
                        <p className="text-sm font-medium mb-2">Stock by chicken type</p>
                        <Table className="min-w-[420px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Chicken Type</TableHead>
                              <TableHead className="text-right">Birds</TableHead>
                              <TableHead className="text-right">Weight</TableHead>
                              <TableHead className="text-right">Value</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {stockByType.filter((row: any) => n(row.birds) > 0 || n(row.weight) > 0).map((row: any) => (
                              <TableRow key={row.birdType}>
                                <TableCell><BirdTypeBadge value={row.birdType} /></TableCell>
                                <TableCell className="text-right">{row.birds || 0}</TableCell>
                                <TableCell className="text-right">{n(row.weight).toFixed(2)} kg</TableCell>
                                <TableCell className="text-right">₹{n(row.value).toFixed(2)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}

                    {(() => {
                      const filtered = stockData.inventory || []
                      return filtered.length > 0 ? (
                        <div className="overflow-x-auto">
                          <Table className="min-w-[500px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Item Name</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead className="text-right">Stock Level</TableHead>
                                <TableHead className="text-right">Unit</TableHead>
                                <TableHead className="text-right">Reorder Level</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filtered.map((item: any, i: number) => (
                                <TableRow key={i}>
                                  <TableCell className="font-medium">{item.name}</TableCell>
                                  <TableCell className="capitalize">{item.type || item.itemType || '-'}</TableCell>
                                  <TableCell className={`text-right ${item.currentStockLevel <= (item.reorderLevel || 0) ? 'text-red-600 font-bold' : ''}`}>
                                    {item.currentStockLevel ?? 0}
                                  </TableCell>
                                  <TableCell className="text-right">{item.unit || 'kg'}</TableCell>
                                  <TableCell className="text-right">{item.reorderLevel || '-'}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      ) : (
                        <p className="text-center py-4 text-muted-foreground">No items match filters</p>
                      )
                    })()}
                    {viewMode === 'chart' && inventoryBarData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={inventoryBarData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="value" fill="#8884d8" name="Stock Level" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && inventoryPieData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={inventoryPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {inventoryPieData.map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Expense Breakdown */}
          <TabsContent value="expenses">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Expense Report</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => expenseData && downloadCSV(expenseData.expenses || expenseData.breakdown, 'expenses')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!expenseData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><Receipt size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Expenses</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{expenseData.summary.totalExpenses.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><Tag size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Categories</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{expenseData.summary.categoryCount}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><FileText size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Entries</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{expenseData.summary.totalCount || expenseData.expenses?.length || 0}</p>
                      </div>
                    </div>
                    {viewMode === 'table' && (
                      <div className="space-y-6">
                        <div className="overflow-x-auto">
                          <p className="text-sm font-medium mb-2">Expense Details</p>
                          <Table className="min-w-[900px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Owner</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="text-right">Amount</TableHead>
                                <TableHead>Payment</TableHead>
                                <TableHead>Notes</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {(expenseData.expenses || []).map((item: any) => (
                                <TableRow key={item.id}>
                                  <TableCell>{item.expenseDate ? new Date(item.expenseDate).toLocaleDateString() : '-'}</TableCell>
                                  <TableCell>{item.expenseOwner || '-'}</TableCell>
                                  <TableCell>{item.category}</TableCell>
                                  <TableCell className="max-w-[240px] truncate">{item.description || '-'}</TableCell>
                                  <TableCell className="text-right">₹{n(item.amount).toFixed(2)}</TableCell>
                                  <TableCell className="capitalize">{String(item.paymentMethod || '-').replace(/_/g, ' ')}</TableCell>
                                  <TableCell className="max-w-[180px] truncate">{item.notes || '-'}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                        <div className="overflow-x-auto">
                          <p className="text-sm font-medium mb-2">Category Summary</p>
                          <Table className="min-w-[500px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Category</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead>Percentage</TableHead>
                                <TableHead>Count</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {expenseData.breakdown.map((item: any, i: number) => (
                                <TableRow key={i}>
                                  <TableCell>{item.category}</TableCell>
                                  <TableCell>₹{item.amount.toFixed(2)}</TableCell>
                                  <TableCell>{item.percentage.toFixed(1)}%</TableCell>
                                  <TableCell>{item.count}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={expenseData.breakdown}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="category" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="amount" fill="#82ca9d" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={expenseData.breakdown} dataKey="amount" nameKey="category" cx="50%" cy="50%" outerRadius={100} label>
                            {expenseData.breakdown.map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Farm-wise */}
          <TabsContent value="farm">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Farm-wise Profit</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => farmReport && downloadCSV(farmReport.farms, 'farms')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!farmReport ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><Home size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Farms</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{farmReport.summary.totalFarms}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-orange-50"><IndianRupee size={16} className="text-orange-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Cost</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{farmReport.summary.totalCost.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><ShoppingCart size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Orders</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{farmReport.summary.totalOrders}</p>
                      </div>
                    </div>
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[500px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Farmer</TableHead>
                              <TableHead>Orders</TableHead>
                              <TableHead>Total Cost</TableHead>
                              <TableHead>Weight</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {farmReport.farms.map((farm: any, i: number) => (
                              <TableRow key={i}>
                                <TableCell>{farm.farmerName}</TableCell>
                                <TableCell>{farm.totalOrders}</TableCell>
                                <TableCell>₹{farm.totalCost.toFixed(2)}</TableCell>
                                <TableCell>{farm.totalWeight.toFixed(2)} kg</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={farmReport.farms.slice(0, 10)}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="farmerName" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="totalCost" fill="#8884d8" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && farmPieData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={farmPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {farmPieData.map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Customer-wise */}
          <TabsContent value="customer">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Customer-wise Sales</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => customerReport && downloadCSV(customerReport.customers, 'customers')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!customerReport ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-50"><Users size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Customers</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{customerReport.summary.totalCustomers}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-50"><IndianRupee size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Revenue</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">₹{customerReport.summary.totalRevenue.toFixed(2)}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-purple-50"><BarChart3 size={16} className="text-purple-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Sales</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold whitespace-nowrap">{customerReport.summary.totalSales}</p>
                      </div>
                    </div>
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <Table className="min-w-[500px]">
                          <TableHeader>
                            <TableRow>
                              <TableHead>Customer</TableHead>
                              <TableHead>Sales</TableHead>
                              <TableHead>Revenue</TableHead>
                              <TableHead>Quantity</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {customerReport.customers.map((customer: any, i: number) => (
                              <TableRow key={i}>
                                <TableCell>{customer.customerName}</TableCell>
                                <TableCell>{customer.totalSales}</TableCell>
                                <TableCell>₹{customer.totalRevenue.toFixed(2)}</TableCell>
                                <TableCell>{customer.totalQuantity.toFixed(2)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {viewMode === 'chart' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={customerReport.customers.slice(0, 10)}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="customerName" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="totalRevenue" fill="#00C49F" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={customerReport.customers.slice(0, 6)} dataKey="totalRevenue" nameKey="customerName" cx="50%" cy="50%" outerRadius={100} label>
                            {customerReport.customers.slice(0, 6).map((_: any, index: number) => <Cell key={index} fill={COLORS[index]} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Outstanding */}
          <TabsContent value="outstanding">
            <Card className="overflow-hidden min-w-0">
              <CardHeader className="px-3 sm:px-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">Retailer Outstanding</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => outstandingData && downloadCSV(outstandingData.data, 'outstanding')}>
                    <Download className="mr-2" size={16} />CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="px-3 sm:px-6">
                {!outstandingData ? <p className="text-center py-8 text-muted-foreground">Generate report</p> : (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                      <div className="p-3 sm:p-4 border rounded bg-red-50 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-red-100"><AlertCircle size={16} className="text-red-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Outstanding</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-red-600 whitespace-nowrap">₹{outstandingData.summary.totalOutstanding.toLocaleString('en-IN')}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded bg-blue-50 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-blue-100"><TrendingUp size={16} className="text-blue-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Overpaid</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-blue-600 whitespace-nowrap">₹{outstandingData.summary.totalOverpaid.toLocaleString('en-IN')}</p>
                      </div>
                      <div className="p-3 sm:p-4 border rounded bg-green-50 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-md bg-green-100"><Users size={16} className="text-green-600" /></div>
                          <p className="text-xs sm:text-sm text-muted-foreground">Total Retailers</p>
                        </div>
                        <p className="text-lg sm:text-2xl font-bold text-green-600 whitespace-nowrap">{outstandingData.summary.totalRetailers}</p>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <Table className="min-w-[500px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead>Retailer</TableHead>
                            <TableHead className="text-right">Total Sales</TableHead>
                            <TableHead className="text-right">Received</TableHead>
                            <TableHead className="text-right font-bold">Outstanding</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {outstandingData.data.slice(0, 20).map((r: any, i: number) => (
                            <TableRow key={i}>
                              <TableCell className="font-medium">{r.name}</TableCell>
                              <TableCell className="text-right">₹{r.totalSales.toLocaleString('en-IN')}</TableCell>
                              <TableCell className="text-right text-green-600">₹{r.totalReceived.toLocaleString('en-IN')}</TableCell>
                              <TableCell className="text-right font-bold text-red-600">₹{r.outstanding.toLocaleString('en-IN')}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    {outstandingData.total > 20 && (
                      <p className="text-center text-sm text-muted-foreground py-2 border-t">
                        Showing top 20 retailers. View full report in Accounting {'>'} Outstanding.
                      </p>
                    )}
                    {viewMode === 'chart' && outstandingBarData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={outstandingBarData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis />
                          <Tooltip formatter={(value: number) => [`₹${value.toLocaleString('en-IN')}`, 'Outstanding']} />
                          <Bar dataKey="value" fill="#ef4444" name="Outstanding" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                    {viewMode === 'pie' && outstandingPieData.length > 0 && (
                      <div className="w-full min-w-0 overflow-hidden">
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie data={outstandingPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                            {outstandingPieData.map((_: any, index: number) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                          </Pie>
                          <Tooltip formatter={(value: number) => `₹${value.toLocaleString('en-IN')}`} />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  )
}
