"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  ArrowLeft, Calendar, Download, FileText, Printer, Search,
  Bird, PackagePlus, PackageMinus, AlertCircle, Scale, Undo2, TrendingDown, IndianRupee,
} from "lucide-react"
import { godownApi, mortalityApi, type GodownSale, type MortalityRecord, type StockLedgerEntry, type StockLedgerResponse } from "@/lib/api"
import { fetchOrgInfo } from "@/lib/org-info"
import { toast } from "sonner"
import { BIRD_TYPES } from "@/lib/bird-types"
import { BirdTypeBadge } from "@/components/bird-type-badge"

function fmtNum(n: number, digits = 0) {
  return Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function fmtDate(d: string) {
  if (!d) return "-"
  return new Date(d + (d.includes("T") ? "" : "T00:00:00")).toLocaleDateString("en-GB")
}

function saleWeightKg(sale: { totalWeight?: number | null }) {
  const weight = Number(sale.totalWeight || 0)
  return Number.isFinite(weight) ? weight : 0
}

function applyGodownSaleWeights(entries: StockLedgerEntry[], sales: GodownSale[]) {
  const byId = new Map(sales.map((sale) => [String(sale.id), sale]))
  return entries.map((entry) => {
    if (entry.movementType !== "SALE") return entry
    const sale = byId.get(String(entry.referenceId))
    if (!sale) return entry
    return { ...entry, weightOut: saleWeightKg(sale) }
  })
}

function finiteKg(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Mortality kg on the ledger is the weight written on the mortality record. */
function applyMortalityRecords(entries: StockLedgerEntry[], records: MortalityRecord[]) {
  const byGodownId = new Map<string, MortalityRecord>()
  const byRecordNo = new Map<string, MortalityRecord>()
  for (const record of records) {
    if (record.source && record.source !== "godown") continue
    const godownId = record.godownMortalityId
    if (godownId) byGodownId.set(String(godownId), record)
    if (record.recordNumber) byRecordNo.set(record.recordNumber, record)
  }

  return entries.map((entry) => {
    if (entry.movementType !== "MORTALITY") return entry
    const record = byGodownId.get(String(entry.referenceId)) || byRecordNo.get(entry.referenceNo)
    const recorded = finiteKg(record?.weightOfDeadBirds) ?? finiteKg(entry.weighedKg)
    const rate = record?.ratePerKg != null ? Number(record.ratePerKg) : entry.ratePerKg
    const amount = record?.amount != null ? Number(record.amount) : entry.amount
    return {
      ...entry,
      referenceNo: record?.recordNumber || entry.referenceNo,
      weightOut: recorded != null ? recorded : entry.weightOut,
      weighedKg: recorded ?? entry.weighedKg,
      averageWeight: recorded != null && entry.birdsOut > 0
        ? recorded / entry.birdsOut
        : entry.averageWeight,
      ratePerKg: rate != null && Number.isFinite(Number(rate)) ? Number(rate) : entry.ratePerKg,
      amount: amount != null && Number.isFinite(Number(amount)) ? Number(amount) : entry.amount,
      weightLoss: null,
    }
  })
}

function typeBadge(type: StockLedgerEntry["movementType"]) {
  if (type === "INWARD") return "bg-emerald-100 text-emerald-800 border-emerald-200"
  if (type === "SALE") return "bg-orange-100 text-orange-800 border-orange-200"
  if (type === "RETURN") return "bg-violet-100 text-violet-800 border-violet-200"
  return "bg-red-100 text-red-800 border-red-200"
}

export default function StockLedgerPage() {
  const yearStart = () => {
    const d = new Date()
    d.setMonth(0, 1)
    return d.toISOString().split("T")[0]
  }

  const [dateFrom, setDateFrom] = useState(yearStart)
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split("T")[0])
  const [type, setType] = useState("all")
  const [chickenType, setChickenType] = useState("all")
  const [search, setSearch] = useState("")
  const [searchInput, setSearchInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [ledger, setLedger] = useState<StockLedgerResponse | null>(null)
  const [orgInfo, setOrgInfo] = useState({ name: "", location: "", phone: "" })

  useEffect(() => {
    fetchOrgInfo().then(setOrgInfo).catch(() => {})
  }, [])

  const fetchLedger = async () => {
    try {
      setLoading(true)
      const [data, salesResult, mortalityResult] = await Promise.all([
        godownApi.getStockLedger({
          startDate: dateFrom,
          endDate: dateTo,
          type,
          birdType: chickenType,
          search: search || undefined,
        }),
        godownApi.sales.getAll().catch(() => []),
        mortalityApi.getAll().catch(() => []),
      ])
      const sales: GodownSale[] = Array.isArray(salesResult) ? salesResult : (salesResult?.data || [])
      const mortalityRecords: MortalityRecord[] = Array.isArray(mortalityResult) ? mortalityResult : []
      if (data?.entries) {
        data.entries = applyMortalityRecords(applyGodownSaleWeights(data.entries, sales), mortalityRecords)
        const soldRows = data.entries.filter((entry) => entry.movementType === "SALE")
        const mortalityRows = data.entries.filter((entry) => entry.movementType === "MORTALITY")
        data.period = {
          ...data.period,
          soldWeight: soldRows.reduce((sum, entry) => sum + Number(entry.weightOut || 0), 0),
          mortalityWeight: mortalityRows.reduce((sum, entry) => sum + Number(entry.weightOut || 0), 0),
          weightOut: data.entries.reduce((sum, entry) => sum + Number(entry.weightOut || 0), 0),
        }
      }
      setLedger(data)
    } catch (e: any) {
      console.error(e)
      toast.error(e?.message || "Failed to load stock ledger")
      setLedger(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLedger()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFrom, dateTo, type, chickenType, search])

  const entries = ledger?.entries || []
  const opening = ledger?.opening || { birds: 0, weight: 0 }
  const period = ledger?.period || {
    birdsIn: 0, birdsOut: 0, weightIn: 0, weightOut: 0, amountIn: 0, amountOut: 0,
    soldBirds: 0, soldWeight: 0, billedSaleWeight: 0, mortalityBirds: 0, mortalityWeight: 0,
    weightLoss: 0, weightLossValue: 0, weightLossPercent: 0, fromWeight: 0, accountedWeight: 0,
    discrepancyKg: 0, reconciliationNote: "", inwardBirds: 0, inwardWeight: 0,
  }
  const closing = ledger?.closing || { birds: 0, weight: 0 }
  const soldBirds = period.soldBirds ?? entries.filter((e) => e.movementType === "SALE").reduce((s, e) => s + e.birdsOut, 0)
  const soldWeight = period.soldWeight ?? entries.filter((e) => e.movementType === "SALE").reduce((s, e) => s + e.weightOut, 0)
  const mortalityBirds = period.mortalityBirds ?? entries.filter((e) => e.movementType === "MORTALITY").reduce((s, e) => s + e.birdsOut, 0)
  const mortalityWeight = period.mortalityWeight ?? entries.filter((e) => e.movementType === "MORTALITY").reduce((s, e) => s + e.weightOut, 0)
  const returnBirds = period.returnBirds ?? entries.filter((e) => e.movementType === "RETURN").reduce((s, e) => s + e.birdsIn, 0)
  const returnWeight = period.returnWeight ?? entries.filter((e) => e.movementType === "RETURN").reduce((s, e) => s + e.weightIn, 0)
  const inwardBirds = period.inwardBirds ?? entries.filter((e) => e.movementType === "INWARD").reduce((s, e) => s + e.birdsIn, 0)
  const inwardWeight = period.inwardWeight ?? entries.filter((e) => e.movementType === "INWARD").reduce((s, e) => s + e.weightIn, 0)
  const weightLoss = period.weightLoss ?? 0
  const weightLossPercent = period.weightLossPercent ?? 0
  const avgWeight = ledger?.avgWeight ?? 0
  const avgRate = ledger?.avgRate ?? 0
  const weightLossValue = period.weightLossValue ?? weightLoss * avgRate
  const unmeasuredLossCount = period.unmeasuredLossCount ?? 0

  const downloadCSV = () => {
    if (!entries.length && opening.birds === 0) {
      toast.error("No data to export")
      return
    }
    const headers = [
      "Date", "Type", "Chicken Type", "Reference", "Party", "Purchase Invoice",
      "Birds In", "Birds Out", "Weight In (kg)", "Weight Out (kg)",
      "Average Weight (kg/bird)", "Weighed (kg)", "Weight Loss (kg)",
      "Rate/kg", "Amount", "Balance Birds", "Balance Weight (kg)", "Notes",
    ].join(",")
    const openingRow = [
      dateFrom, "OPENING", chickenType === "all" ? "" : chickenType, "-", "Opening Balance", "",
      "", "", "", "",
      avgWeight ? avgWeight.toFixed(2) : "",
      "", "",
      "", "", opening.birds, opening.weight.toFixed(2), "",
    ].join(",")
    const rows = entries.map((e) => [
      e.date,
      e.movementType,
      e.birdType || "",
      `"${e.referenceNo || ""}"`,
      `"${(e.party || "").replace(/"/g, '""')}"`,
      e.purchaseInvoiceNo || "",
      e.birdsIn || "",
      e.birdsOut || "",
      e.weightIn || "",
      e.weightOut || "",
      e.averageWeight ?? "",
      e.weighedKg ?? "",
      e.weightLoss ?? "",
      e.ratePerKg ?? "",
      e.amount ?? "",
      e.runningBirds,
      e.runningWeight,
      `"${(e.notes || "").replace(/"/g, '""')}"`,
    ].join(","))
    const closingRow = [
      dateTo, "CLOSING", chickenType === "all" ? "" : chickenType, "-", "Closing Balance", "",
      period.birdsIn, period.birdsOut, period.weightIn, period.weightOut,
      avgWeight ? avgWeight.toFixed(2) : "",
      "", weightLoss ? weightLoss.toFixed(2) : "",
      "", "", closing.birds, closing.weight.toFixed(2), "",
    ].join(",")
    const blob = new Blob([[headers, openingRow, ...rows, closingRow].join("\n")], {
      type: "text/csv;charset=utf-8;",
    })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `stock_ledger_${dateFrom}_${dateTo}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const downloadPDF = async () => {
    const org = await fetchOrgInfo()
    const { default: jsPDF } = await import("jspdf")
    const { default: autoTable } = await import("jspdf-autotable")
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
    const pageW = doc.internal.pageSize.getWidth()

    let titleY = 16
    if (org.name) {
      doc.setFontSize(14)
      doc.setFont("helvetica", "bold")
      doc.text(org.name, 14, 12)
      doc.setFontSize(8)
      doc.setFont("helvetica", "normal")
      let iy = 17
      if (org.location) { doc.text(org.location, 14, iy); iy += 4 }
      if (org.phone) { doc.text(`Phone: ${org.phone}`, 14, iy); iy += 4 }
      titleY = iy + 2
    }

    doc.setFontSize(16)
    doc.setFont("helvetica", "bold")
    doc.text("Godown Stock Ledger", pageW / 2, titleY, { align: "center" })
    doc.setFontSize(9)
    doc.setFont("helvetica", "normal")
    doc.text(
      `Period: ${fmtDate(dateFrom)} - ${fmtDate(dateTo)}`,
      pageW / 2,
      titleY + 6,
      { align: "center" },
    )
    doc.text(
      `Average weight ${fmtNum(avgWeight, 2)} kg/bird · Average rate ₹${fmtNum(avgRate, 2)}/kg · Weight loss ${fmtNum(weightLoss, 2)} kg = ₹${fmtNum(weightLossValue, 2)}`,
      pageW / 2,
      titleY + 11,
      { align: "center" },
    )

    const body: any[] = [
      [
        { content: "Opening Balance", colSpan: 9, styles: { fontStyle: "bold" as const, halign: "right" as const } },
        avgWeight ? fmtNum(avgWeight, 2) : "-",
        "-",
        String(opening.birds),
        `${opening.weight.toFixed(2)} kg`,
        "",
      ],
      ...entries.map((e) => [
        fmtDate(e.date),
        e.movementType,
        e.birdType || "-",
        e.referenceNo,
        e.party || "-",
        e.birdsIn || "-",
        e.birdsOut || "-",
        e.weightIn ? `${e.weightIn.toFixed(2)}` : "-",
        e.weightOut ? `${e.weightOut.toFixed(2)}` : "-",
        e.averageWeight != null ? fmtNum(e.averageWeight, 2) : "-",
        e.weightLoss != null ? fmtNum(e.weightLoss, 2) : "-",
        String(e.runningBirds),
        `${Number(e.runningWeight).toFixed(2)} kg`,
        e.amount != null ? `₹${fmtNum(e.amount, 2)}` : "-",
      ]),
      [
        { content: "Closing Balance", colSpan: 9, styles: { fontStyle: "bold" as const, halign: "right" as const } },
        avgWeight ? fmtNum(avgWeight, 2) : "-",
        "-",
        String(closing.birds),
        `${closing.weight.toFixed(2)} kg`,
        "",
      ],
    ]

    autoTable(doc, {
      startY: titleY + 16,
      head: [["Date", "Type", "Chicken", "Ref", "Party", "In", "Out", "Wt In", "Wt Out", "Avg Wt", "Wt Loss", "Bal Birds", "Bal Wt", "Amount"]],
      body,
      styles: { fontSize: 7, cellPadding: 1.5 },
      headStyles: { fillColor: [30, 64, 175], fontSize: 7 },
    })

    doc.save(`stock_ledger_${dateFrom}_${dateTo}.pdf`)
  }

  const handlePrint = async () => {
    const org = await fetchOrgInfo()
    const esc = (v: unknown) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")

    const rows = entries.length
      ? entries.map((e) => `
          <tr>
            <td>${esc(fmtDate(e.date))}</td>
            <td>${esc(e.movementType)}</td>
            <td>${esc(e.birdType || "—")}</td>
            <td>${esc(e.referenceNo)}</td>
            <td>${esc(e.party || "-")}</td>
            <td>${esc(e.purchaseInvoiceNo || "—")}</td>
            <td class="num">${e.birdsIn ? `+${fmtNum(e.birdsIn)}` : "—"}</td>
            <td class="num">${e.birdsOut ? `−${fmtNum(e.birdsOut)}` : "—"}</td>
            <td class="num">${e.weightIn ? fmtNum(e.weightIn, 2) : "—"}</td>
            <td class="num">${e.weightOut ? fmtNum(e.weightOut, 2) : "—"}</td>
            <td class="num">${e.averageWeight != null ? fmtNum(e.averageWeight, 2) : "—"}</td>
            <td class="num">${e.weightLoss != null ? fmtNum(e.weightLoss, 2) : "—"}</td>
            <td class="num">${e.ratePerKg != null ? `₹${fmtNum(e.ratePerKg, 2)}` : "—"}</td>
            <td class="num">${e.amount != null ? `₹${fmtNum(e.amount, 2)}` : "—"}</td>
            <td class="num">${fmtNum(e.runningBirds)}</td>
            <td class="num">${fmtNum(e.runningWeight, 2)} kg</td>
          </tr>`).join("")
      : `<tr><td colspan="16" style="text-align:center;padding:16px">No stock movements in this period</td></tr>`

    const html = `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Stock Ledger ${esc(dateFrom)} to ${esc(dateTo)}</title>
          <style>
            @page { size: A4 landscape; margin: 8mm; }
            body { font-family: Arial, sans-serif; color: #111; margin: 0; padding: 12px; }
            h1, h2, p { margin: 0; text-align: center; }
            h2 { font-size: 16px; }
            h1 { font-size: 20px; margin-top: 4px; }
            .period { font-size: 12px; margin: 4px 0 12px; }
            .summary { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
            .summary td { border: 1px solid #111; padding: 6px 8px; font-size: 11px; width: 12.5%; }
            .summary .label { font-size: 10px; color: #444; }
            .summary .val { font-size: 13px; font-weight: 700; }
            table.ledger { width: 100%; border-collapse: collapse; }
            table.ledger th, table.ledger td { border: 1px solid #111; padding: 4px 5px; font-size: 10px; }
            table.ledger th { background: #1e3a5f; color: #fff; }
            .num { text-align: right; white-space: nowrap; }
            .open { background: #dbeafe; font-weight: 600; }
            .totals { background: #e2e8f0; font-weight: 600; }
            .close { background: #e0e7ff; font-weight: 700; }
            .foot { margin-top: 10px; font-size: 10px; color: #444; }
          </style>
        </head>
        <body>
          ${org.name ? `<h2>${esc(org.name)}</h2>` : ""}
          <h1>Godown Stock Ledger</h1>
          <p class="period">${esc(fmtDate(dateFrom))} — ${esc(fmtDate(dateTo))}</p>
          <table class="summary">
            <tr>
              <td><div class="label">Opening</div><div class="val">${fmtNum(opening.birds)}</div><div>${fmtNum(opening.weight, 2)} kg</div></td>
              <td><div class="label">Inward</div><div class="val">+${fmtNum(inwardBirds)}</div><div>${fmtNum(inwardWeight, 2)} kg</div></td>
              <td><div class="label">Returns</div><div class="val">+${fmtNum(returnBirds)}</div><div>${fmtNum(returnWeight, 2)} kg</div></td>
              <td><div class="label">Sold</div><div class="val">−${fmtNum(soldBirds)}</div><div>${fmtNum(soldWeight, 2)} kg</div></td>
              <td><div class="label">Mortality</div><div class="val">−${fmtNum(mortalityBirds)}</div><div>${fmtNum(mortalityWeight, 2)} kg</div></td>
              <td><div class="label">Weight Loss</div><div class="val">${fmtNum(weightLoss, 2)} kg</div><div>₹${fmtNum(weightLossValue, 2)}</div></td>
              <td><div class="label">Closing</div><div class="val">${fmtNum(closing.birds)}</div><div>${fmtNum(closing.weight, 2)} kg</div></td>
              <td><div class="label">Period Value</div><div>In ₹${fmtNum(period.amountIn, 2)}</div><div>Out ₹${fmtNum(period.amountOut, 2)}</div></td>
            </tr>
            <tr>
              <td colspan="4"><div class="label">Average Weight</div><div class="val">${fmtNum(avgWeight, 2)} kg/bird</div></td>
              <td colspan="4"><div class="label">Average Rate</div><div class="val">₹${fmtNum(avgRate, 2)}/kg</div></td>
            </tr>
          </table>
          <table class="ledger">
            <thead>
              <tr>
                <th>Date</th><th>Type</th><th>Chicken</th><th>Reference</th><th>Party</th><th>Purchase Inv</th>
                <th>Birds In</th><th>Birds Out</th><th>Wt In</th><th>Wt Out</th>
                <th>Avg Wt</th><th>Wt Loss</th>
                <th>Rate</th><th>Amount</th><th>Bal. Birds</th><th>Bal. Wt</th>
              </tr>
            </thead>
            <tbody>
              <tr class="open">
                <td colspan="6" style="text-align:right">Opening Balance (${esc(fmtDate(dateFrom))})</td>
                <td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>
                <td class="num">${fmtNum(avgWeight, 2)}</td><td class="num">—</td>
                <td class="num">—</td><td class="num">—</td>
                <td class="num">${fmtNum(opening.birds)}</td>
                <td class="num">${fmtNum(opening.weight, 2)} kg</td>
              </tr>
              ${rows}
              <tr class="totals">
                <td colspan="6" style="text-align:right">Period Totals</td>
                <td class="num">+${fmtNum(period.birdsIn)}</td>
                <td class="num">−${fmtNum(period.birdsOut)}</td>
                <td class="num">${fmtNum(period.weightIn, 2)}</td>
                <td class="num">${fmtNum(period.weightOut, 2)}</td>
                <td class="num">${fmtNum(avgWeight, 2)}</td>
                <td class="num">${fmtNum(weightLoss, 2)}</td>
                <td></td>
                <td class="num">In ₹${fmtNum(period.amountIn, 2)}<br/>Out ₹${fmtNum(period.amountOut, 2)}</td>
                <td></td><td></td>
              </tr>
              <tr class="close">
                <td colspan="6" style="text-align:right">Closing Balance (${esc(fmtDate(dateTo))})</td>
                <td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>
                <td class="num">${fmtNum(avgWeight, 2)}</td><td class="num">—</td>
                <td class="num">—</td><td class="num">—</td>
                <td class="num">${fmtNum(closing.birds)}</td>
                <td class="num">${fmtNum(closing.weight, 2)} kg</td>
              </tr>
            </tbody>
          </table>
          <p class="foot">Stock kg = birds × avg weight ${esc(fmtNum(avgWeight, 2))} kg. Avg rate ₹${esc(fmtNum(avgRate, 2))}/kg. Weight loss ${esc(fmtNum(weightLoss, 2))} kg = ₹${esc(fmtNum(weightLossValue, 2))}.${unmeasuredLossCount > 0 ? ` ${esc(unmeasuredLossCount)} movement(s) have no weighed kg, so they are not counted as zero loss.` : ""}</p>
        </body>
      </html>`

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.right = "0"
    iframe.style.bottom = "0"
    iframe.style.width = "0"
    iframe.style.height = "0"
    iframe.style.border = "0"
    iframe.setAttribute("aria-hidden", "true")
    document.body.appendChild(iframe)

    const cleanup = () => {
      window.setTimeout(() => iframe.remove(), 100)
    }

    iframe.onload = () => {
      const win = iframe.contentWindow
      if (!win) return cleanup()
      win.focus()
      win.addEventListener("afterprint", cleanup)
      try {
        win.print()
      } catch {
        cleanup()
      }
    }

    const iframeDoc = iframe.contentDocument
    if (iframeDoc) {
      iframeDoc.open()
      iframeDoc.write(html)
      iframeDoc.close()
    } else {
      cleanup()
      toast.error("Unable to open print preview")
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-8 print:space-y-4">
        <div className="flex flex-col gap-4 print:hidden lg:flex-row lg:items-start lg:gap-20">
          <div className="min-w-0">
            
            <div className="flex items-center gap-3">
              
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Stock Ledger</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
                  Chronological bird stock movements with opening, period, closing, and weight loss
                </p>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 self-start lg:ml-auto">
  <Button variant="outline" size="sm" onClick={downloadCSV}>
    <Download size={14} className="mr-1" /> CSV
  </Button>

  <Button variant="outline" size="sm" onClick={downloadPDF}>
    <FileText size={14} className="mr-1" /> PDF
  </Button>

  <Button variant="outline" size="sm" onClick={handlePrint}>
    <Printer size={14} className="mr-1" /> Print
  </Button>
</div>
        </div>

        <div className="hidden print:block text-center mb-4">
          {orgInfo.name && <h2 className="text-xl font-bold">{orgInfo.name}</h2>}
          <h1 className="text-lg font-semibold">Godown Stock Ledger</h1>
          <p className="text-sm">{fmtDate(dateFrom)} — {fmtDate(dateTo)}</p>
        </div>

        

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5 [&>*]:break-words">
          <Card className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-800/50 dark:bg-blue-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-300">
              <Bird size={20} /> Opening
            </div>
            <div className="text-xl font-bold tracking-tight text-blue-900 dark:text-blue-100 sm:text-2xl">{fmtNum(opening.birds)}</div>
            <div className="mt-0.5 text-xs text-blue-600 dark:text-blue-400">{fmtNum(opening.weight, 2)} kg</div>
          </Card>
          <Card className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-800/50 dark:bg-emerald-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <PackagePlus size={20} /> Inward
            </div>
            <div className="text-xl font-bold tracking-tight text-emerald-900 dark:text-emerald-100 sm:text-2xl">+{fmtNum(inwardBirds)}</div>
            <div className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">{fmtNum(inwardWeight, 2)} kg</div>
          </Card>
          <Card className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 dark:border-violet-800/50 dark:bg-violet-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300">
              <Undo2 size={20} /> Returns
            </div>
            <div className="text-xl font-bold tracking-tight text-violet-900 dark:text-violet-100 sm:text-2xl">+{fmtNum(returnBirds)}</div>
            <div className="mt-0.5 text-xs text-violet-600 dark:text-violet-400">{fmtNum(returnWeight, 2)} kg</div>
          </Card>
          <Card className="rounded-2xl border border-orange-200 bg-orange-50/50 p-4 dark:border-orange-800/50 dark:bg-orange-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-orange-700 dark:text-orange-300">
              <PackageMinus size={20} /> Sold
            </div>
            <div className="text-xl font-bold tracking-tight text-orange-900 dark:text-orange-100 sm:text-2xl">−{fmtNum(soldBirds)}</div>
            <div className="mt-0.5 text-xs text-orange-600 dark:text-orange-400">{fmtNum(soldWeight, 2)} kg</div>
          </Card>
          <Card className="rounded-2xl border border-red-200 bg-red-50/50 p-4 dark:border-red-800/50 dark:bg-red-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300">
              <AlertCircle size={20} /> Mortality
            </div>
            <div className="text-xl font-bold tracking-tight text-red-900 dark:text-red-100 sm:text-2xl">−{fmtNum(mortalityBirds)}</div>
            <div className="mt-0.5 text-xs text-red-600 dark:text-red-400">{fmtNum(mortalityWeight, 2)} kg</div>
          </Card>
          <Card className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-800/50 dark:bg-amber-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
              <TrendingDown size={20} /> Weight Loss
            </div>
            <div className="text-xl font-bold tracking-tight text-amber-950 dark:text-amber-100 sm:text-2xl">{fmtNum(weightLoss, 2)} kg</div>
            <div className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
              ₹{fmtNum(weightLossValue, 2)}
              {weightLossPercent > 0 ? ` · ${fmtNum(weightLossPercent, 2)}%` : ""}
              {period.discrepancyKg ? ` · check ${fmtNum(period.discrepancyKg, 2)} kg` : ""}
            </div>
          </Card>
          <Card className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-800/50 dark:bg-teal-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-teal-800 dark:text-teal-300">
              <Scale size={20} /> Average Weight
            </div>
            <div className="text-xl font-bold tracking-tight text-teal-950 dark:text-teal-100 sm:text-2xl">{fmtNum(avgWeight, 2)}</div>
            <div className="mt-0.5 text-xs text-teal-700 dark:text-teal-400">kg/bird</div>
          </Card>
          <Card className="rounded-2xl border border-cyan-200 bg-cyan-50/50 p-4 dark:border-cyan-800/50 dark:bg-cyan-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-cyan-800 dark:text-cyan-300">
              <IndianRupee size={20} /> Average Rate
            </div>
            <div className="text-xl font-bold tracking-tight text-cyan-950 dark:text-cyan-100 sm:text-2xl">₹{fmtNum(avgRate, 2)}</div>
            <div className="mt-0.5 text-xs text-cyan-700 dark:text-cyan-400">per kg</div>
          </Card>
          <Card className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-800/50 dark:bg-indigo-900/20">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              <Scale size={20} /> Closing
            </div>
            <div className="text-xl font-bold tracking-tight text-indigo-900 dark:text-indigo-100 sm:text-2xl">{fmtNum(closing.birds)}</div>
            <div className="mt-0.5 text-xs text-indigo-600 dark:text-indigo-400">{fmtNum(closing.weight, 2)} kg</div>
          </Card>
          <Card className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-300">Period Value</div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">In ₹{fmtNum(period.amountIn, 2)}</div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Out ₹{fmtNum(period.amountOut, 2)}</div>
          </Card>
        </div>
<Card className="rounded-2xl p-4 print:hidden">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
            <div className="md:flex-1 md:min-w-[220px]">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Search</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="rounded-full pl-8"
                    placeholder="Ref no, party, invoice, notes..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && setSearch(searchInput.trim())}
                  />
                </div>
                <Button onClick={() => setSearch(searchInput.trim())} disabled={loading} className="rounded-full">
                  {loading ? "Loading..." : "Apply"}
                </Button>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 mb-1 ">
                <Calendar size={12} /> From
              </label>
              <Input 
              className="rounded-full"
              type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 mb-1">
                <Calendar size={12} /> To
              </label>
              <Input 
              className="rounded-full"
              type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Type</label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger className="rounded-full">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Movements</SelectItem>
                  <SelectItem value="inward">Inward (+)</SelectItem>
                  <SelectItem value="sale">Sale (−)</SelectItem>
                  <SelectItem value="return">Return (+)</SelectItem>
                  <SelectItem value="mortality">Mortality (−)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Chicken type</label>
              <Select value={chickenType} onValueChange={setChickenType}>
                <SelectTrigger className="rounded-full">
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
          </div>
        </Card>
        <Card className="overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <Table className="[&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-3">
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Date</TableHead>
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Type</TableHead>
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Chicken</TableHead>
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reference</TableHead>
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Party / Detail</TableHead>
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Purchase Inv</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-emerald-700">Birds In</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-orange-700">Birds Out</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Wt In</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Wt Out</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-teal-800">Avg Wt</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-amber-800">Wt Loss</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rate</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bal. Birds</TableHead>
                  <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bal. Wt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="bg-blue-50/80 font-medium dark:bg-blue-900/15">
                  <TableCell colSpan={6} className="text-right text-blue-800 dark:text-blue-300">
                    Opening Balance ({fmtDate(dateFrom)})
                  </TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right text-teal-800 dark:text-teal-300">{fmtNum(avgWeight, 2)}</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right font-bold text-blue-900 dark:text-blue-200">{fmtNum(opening.birds)}</TableCell>
                  <TableCell className="text-right font-bold text-blue-900 dark:text-blue-200">{fmtNum(opening.weight, 2)} kg</TableCell>
                </TableRow>

                {loading ? (
                  <TableRow>
                    <TableCell colSpan={16} className="text-center py-10 text-muted-foreground animate-pulse">
                      Loading stock movements...
                    </TableCell>
                  </TableRow>
                ) : entries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={16} className="text-center py-10 text-muted-foreground">
                      No stock movements in this period
                    </TableCell>
                  </TableRow>
                ) : (
                  entries.map((e) => (
                    <TableRow key={`${e.movementType}-${e.referenceId}`} className="hover:bg-muted/30">
                      <TableCell className="whitespace-nowrap text-sm">{fmtDate(e.date)}</TableCell>
                      <TableCell>
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wide ${typeBadge(e.movementType)}`}>
                          {e.movementType}
                        </span>
                      </TableCell>
                      <TableCell><BirdTypeBadge value={e.birdType} /></TableCell>
                      <TableCell className="font-mono text-xs">{e.referenceNo}</TableCell>
                      <TableCell className="max-w-[180px] truncate" title={e.party}>{e.party}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{e.purchaseInvoiceNo || "—"}</TableCell>
                      <TableCell className="text-right text-emerald-700 font-medium">
                        {e.birdsIn ? `+${fmtNum(e.birdsIn)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right text-orange-700 font-medium">
                        {e.birdsOut ? `−${fmtNum(e.birdsOut)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {e.weightIn ? `${fmtNum(e.weightIn, 2)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {e.weightOut ? `${fmtNum(e.weightOut, 2)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm text-teal-800 dark:text-teal-300">
                        {e.averageWeight != null ? fmtNum(e.averageWeight, 2) : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm text-amber-800 dark:text-amber-300">
                        {e.weightLoss != null ? (
                          <div>
                            <div>{fmtNum(e.weightLoss, 2)}</div>
                            {e.weighedKg != null ? (
                              <div className="text-[10px] font-normal text-muted-foreground">weighed {fmtNum(e.weighedKg, 2)}</div>
                            ) : null}
                          </div>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {e.ratePerKg != null ? `₹${fmtNum(e.ratePerKg, 2)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {e.amount != null ? `₹${fmtNum(e.amount, 2)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right font-semibold">{fmtNum(e.runningBirds)}</TableCell>
                      <TableCell className="text-right font-semibold">{fmtNum(e.runningWeight, 2)} kg</TableCell>
                    </TableRow>
                  ))
                )}

                <TableRow className="bg-slate-100 font-medium border-t-2 dark:bg-slate-800/50">
                  <TableCell colSpan={6} className="text-right dark:text-slate-200">Period Totals</TableCell>
                  <TableCell className="text-right text-emerald-700">+{fmtNum(period.birdsIn)}</TableCell>
                  <TableCell className="text-right text-orange-700">−{fmtNum(period.birdsOut)}</TableCell>
                  <TableCell className="text-right">{fmtNum(period.weightIn, 2)}</TableCell>
                  <TableCell className="text-right">{fmtNum(period.weightOut, 2)}</TableCell>
                  <TableCell className="text-right text-teal-800 dark:text-teal-300">{fmtNum(avgWeight, 2)}</TableCell>
                  <TableCell className="text-right text-amber-800 dark:text-amber-300">{fmtNum(weightLoss, 2)}</TableCell>
                  <TableCell />
                  <TableCell className="text-right text-xs">
                    <div>In ₹{fmtNum(period.amountIn, 2)}</div>
                    <div>Out ₹{fmtNum(period.amountOut, 2)}</div>
                  </TableCell>
                  <TableCell />
                  <TableCell />
                </TableRow>

                <TableRow className="bg-indigo-50 font-bold dark:bg-indigo-900/15">
                  <TableCell colSpan={6} className="text-right text-indigo-900 dark:text-indigo-300">
                    Closing Balance ({fmtDate(dateTo)})
                  </TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right text-teal-800 dark:text-teal-300">{fmtNum(avgWeight, 2)}</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right">—</TableCell>
                  <TableCell className="text-right text-lg text-indigo-900 dark:text-indigo-200">{fmtNum(closing.birds)}</TableCell>
                  <TableCell className="text-right text-indigo-900 dark:text-indigo-200">{fmtNum(closing.weight, 2)} kg</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </Card>

        <p className="text-xs text-muted-foreground print:hidden">
          Weight loss = opening {fmtNum(opening.weight, 2)} kg + inward {fmtNum(period.reconciliation?.inwardWeight ?? period.inwardWeight ?? 0, 2)} kg + returns in {fmtNum(period.reconciliation?.returnWeightIn ?? 0, 2)} kg − sold {fmtNum(period.reconciliation?.soldWeight ?? period.billedSaleWeight ?? 0, 2)} kg − mortality stock {fmtNum(period.reconciliation?.mortalityWeight ?? 0, 2)} kg − returns out {fmtNum(period.reconciliation?.returnWeightOut ?? 0, 2)} kg − closing {fmtNum(period.reconciliation?.closingWeight ?? closing.weight, 2)} kg.
          Cost = {fmtNum(weightLoss, 2)} kg × ₹{fmtNum(ledger?.periodAverageRate ?? avgRate, 2)}/kg = ₹{fmtNum(weightLossValue, 2)}. This cost is not added to COGS.
          {period.reconciliationNote ? ` ${period.reconciliationNote}` : ""}
          {unmeasuredLossCount > 0 ? ` ${unmeasuredLossCount} movement(s) have no weighed kg.` : ""}
        </p>
      </div>
    </DashboardLayout>
  )
}
