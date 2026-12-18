"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  CircleAlert,
  Boxes,
  ClipboardCheck,
  ExternalLink,
  Loader2,
  RefreshCw,
  Settings2,
  ShoppingCart,
  Truck,
  ThumbsUp,
  UserCog,
  Warehouse,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useSupplyChainKpi } from "./hooks/useSupplyChainKpi";
import { PerformanceInsights } from "./PerformanceInsights";
import { DetailedInsights } from "./DetailedInsights";
import { fetchAllSupplyChainDrilldown } from "./api";
import type { SupplyChainDepartment, SupplyChainKpi } from "./types";

const reasonLabels: Record<string, string> = {
  NOT_BUILT: "Not available yet",
  NO_DATA: "No data for this period",
  TRACK_ONLY: "For tracking only",
  NO_WEIGHT: "Not scored (weight 0)",
};

const departmentLabels: Record<string, string> = {
  procurement: "Procurement Dept. — PMPO",
  logistics: "Logistics Department",
  inbound: "Inbound Warehouse",
  outbound: "Outbound Warehouse",
  sca: "Supply Chain Admin (SCA)",
  scco: "Coordination Officer (SCCO)",
};

function formatValue(value: number | null, unit: string, empty = "--") {
  if (value === null || value === undefined) return empty;
  if (unit === "PERCENT") return `${value.toFixed(2)}%`;
  if (unit === "DAYS") return `${value.toFixed(1)} days`;
  if (unit === "PESOS" || unit === "PESOS_PER_CASE") {
    return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
  }
  return new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 }).format(value);
}

function formatCounts(counts: SupplyChainKpi["counts"]) {
  if (!counts) return "";
  return Object.entries(counts)
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([key, value]) => `${key.replace(/([a-z])([A-Z])/g, "$1 $2")}: ${value}`)
    .join(" · ");
}

function progressTone(score: number | null) {
  if (score === null || score === undefined) return { track: "bg-muted", fill: "bg-muted-foreground/40", text: "text-muted-foreground", badge: "bg-muted text-muted-foreground", label: "No score" };
  if (score >= 85) return { track: "bg-emerald-500/15", fill: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400", badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", label: "Good" };
  if (score >= 75) return { track: "bg-yellow-500/15", fill: "bg-yellow-500", text: "text-yellow-600 dark:text-yellow-400", badge: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-300", label: "Okay" };
  if (score > 50) return { track: "bg-orange-500/15", fill: "bg-orange-500", text: "text-orange-600 dark:text-orange-400", badge: "bg-orange-500/10 text-orange-700 dark:text-orange-300", label: "Warning" };
  return { track: "bg-red-500/15", fill: "bg-red-500", text: "text-red-600 dark:text-red-400", badge: "bg-red-500/10 text-red-700 dark:text-red-300", label: "Bad" };
}

function kpiAttainment(kpi: SupplyChainKpi) {
  if (kpi.value === null || kpi.value === undefined || kpi.target === null || kpi.target === undefined || kpi.target <= 0 || kpi.direction === "TRACK_ONLY") return kpi.score;
  return kpi.direction === "AT_MOST" ? (kpi.value === 0 ? 100 : (kpi.target / kpi.value) * 100) : (kpi.value / kpi.target) * 100;
}

function ScoreStatusIcon({ score, className = "h-4 w-4" }: { score: number | null; className?: string }) {
  const tone = progressTone(score);
  if (tone.label === "No score") return null;
  if (tone.label === "Good") return <CheckCircle2 className={`${className} ${tone.text}`} aria-label="Good" />;
  if (tone.label === "Okay") return <ThumbsUp className={`${className} ${tone.text}`} aria-label="Okay" />;
  if (tone.label === "Warning") return <CircleAlert className={`${className} ${tone.text}`} aria-label="Warning" />;
  return <XCircle className={`${className} ${tone.text}`} aria-label="Bad" />;
}

function DepartmentIcon({ departmentKey, className = "text-primary" }: { departmentKey: string; className?: string }) {
  const key = departmentKey.toLowerCase();
  const Icon = key === "logistics" ? Truck : key === "procurement" ? ShoppingCart : key === "sca" ? ClipboardCheck : key === "scco" ? UserCog : key.includes("inbound") || key.includes("outbound") ? Warehouse : Boxes;
  return <Icon className={`h-5 w-5 shrink-0 ${className}`} aria-hidden="true" />;
}

function ScoreProgress({ score, target, targetUnit = "PERCENT", actualValue, direction, compact = false }: { score: number | null; target?: number | null; targetUnit?: string; actualValue?: number | null; direction?: string | null; compact?: boolean }) {
  const attainment = actualValue !== null && actualValue !== undefined && target !== null && target !== undefined && target > 0 && direction !== "TRACK_ONLY"
    ? direction === "AT_MOST" ? (actualValue === 0 ? 100 : (target / actualValue) * 100) : (actualValue / target) * 100
    : score;
  const tone = progressTone(attainment);
  const width = Math.max(0, Math.min(100, attainment ?? 0));
  return <div className={compact ? "space-y-1" : "space-y-2"}>
    <div className="flex items-center justify-between gap-3 text-xs"><span className={`flex items-center gap-1.5 font-medium ${tone.text}`}><ScoreStatusIcon score={attainment} className="h-3.5 w-3.5" />{tone.label}</span><span className={`tabular-nums ${tone.text}`}>{attainment === null || attainment === undefined ? "--" : `${attainment.toFixed(1)}%`}{target !== undefined && target !== null ? ` · target ${formatValue(target, targetUnit)}` : ""}</span></div>
    <div className={`h-2 w-full overflow-hidden rounded-full ${tone.track}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={attainment ?? 0}>
      <div className={`h-full rounded-full transition-all duration-500 ${tone.fill}`} style={{ width: `${width}%` }} />
    </div>
  </div>;
}

function trendDateKey(items: Record<string, unknown>[]) {
  const keys = ["date", "day", "week", "period", "label"];
  return Object.keys(items[0] || {}).find(key => /date|day|week|period|time/i.test(key) && items.some(item => typeof item[key] === "string")) || keys.find(key => items.some(item => typeof item[key] === "string"));
}

function TrendPreview({ data, kpi, rows }: { data?: Record<string, unknown>; kpi: SupplyChainKpi; rows: Record<string, unknown>[] }) {
  const points = Array.isArray(data?.days)
    ? data.days
    : Array.isArray(data?.weeks)
      ? data.weeks
      : [];
  const records = points.filter(point => point && typeof point === "object") as Record<string, unknown>[];
  const dateKey = trendDateKey(records);
  let chartData: Record<string, unknown>[] = records.map(record => ({ ...record, target: kpi.target, label: dateKey ? String(record[dateKey]) : "" }));
  let seriesKeys = ["dayPercent", "cumulativePercent", "scorePercent", "percent", "score", "value"].filter(key => records.some(record => typeof record[key] === "number"));
  let derived = false;

  if (!chartData.length && rows.length) {
    const rowDateKey = trendDateKey(rows);
    if (rowDateKey) {
      const metricKey = Object.keys(rows[0]).find(key => /percent|percentage|score|accuracy|rate|compliance|ontime|complete|available|actual|value|points|earned/i.test(key) && !/id|code|number/i.test(key) && rows.some(row => typeof row[key] === "number"));
      const grouped = new Map<string, { count: number; total: number }>();
      rows.forEach(row => {
        const raw = row[rowDateKey];
        if (typeof raw !== "string") return;
        const parsed = new Date(raw);
        if (Number.isNaN(parsed.getTime())) return;
        const label = parsed.toISOString().slice(0, 10);
        const current = grouped.get(label) || { count: 0, total: 0 };
        current.count += 1;
        if (metricKey && typeof row[metricKey] === "number") current.total += row[metricKey] as number;
        grouped.set(label, current);
      });
      chartData = [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, values]) => ({ label, [metricKey || "records"]: metricKey ? values.total / values.count : values.count, target: metricKey ? kpi.target : null }));
      seriesKeys = chartData.length ? [metricKey || "records"] : [];
      derived = true;
    }
  }

  if (!chartData.length || !seriesKeys.length) return null;
  const chartMetricName = seriesKeys[0] === "records" ? "Records" : seriesKeys[0]?.replace(/([a-z])([A-Z])/g, "$1 $2");
  return <div className="space-y-2 rounded-lg border bg-muted/20 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{derived && seriesKeys[0] !== "records" ? `${chartMetricName} over time` : derived ? "Records over time" : "Trend preview"}</p><p className="text-sm text-muted-foreground">{derived ? "Derived from dated drill-down rows for the selected period." : "Time-series data returned by the KPI source."}</p></div><div className="h-56 w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}><CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={24} /><YAxis domain={kpi.unit === "PERCENT" || !derived ? [0, 100] : [0, "auto"]} unit={kpi.unit === "PERCENT" || !derived ? "%" : ""} tick={{ fontSize: 11 }} /><Tooltip /><Legend /><Line type="monotone" dataKey={seriesKeys[0]} name={chartMetricName} stroke="#2563eb" strokeWidth={2} dot={false} connectNulls={false} />{seriesKeys[1] && <Line type="monotone" dataKey={seriesKeys[1]} name={seriesKeys[1] === "cumulativePercent" ? "Cumulative %" : seriesKeys[1]} stroke="#16a34a" strokeWidth={2} dot={false} connectNulls={false} />}{(kpi.target !== null && (!derived || seriesKeys[0] !== "records")) && <Line type="monotone" dataKey="target" name="Target" stroke="#f97316" strokeDasharray="5 5" dot={false} />}</LineChart></ResponsiveContainer></div></div>;
}

function KpiRow({ kpi, onDrilldown }: { kpi: SupplyChainKpi; onDrilldown: (kpi: SupplyChainKpi) => void }) {
  const reason = kpi.reason ? reasonLabels[kpi.reason] || kpi.reason : undefined;
  return (
    <div className="group border-b px-1 py-2.5 transition-colors last:border-0 hover:bg-muted/30">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium leading-tight">{kpi.label}</p>
          <p className="mt-1 truncate text-[11px] text-muted-foreground" title={formatCounts(kpi.counts)}>
            {kpi.direction === "TRACK_ONLY" ? "Track only" : kpi.direction === "AT_MOST" ? "Lower is better" : "Higher is better"}
            {formatCounts(kpi.counts) && ` · ${formatCounts(kpi.counts)}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ScoreStatusIcon score={kpiAttainment(kpi)} />
          <div className="text-right leading-tight">
            <p className="text-sm font-bold tabular-nums">{formatValue(kpi.value, kpi.unit)}</p>
            <p className="text-[10px] text-muted-foreground">{kpi.target !== null ? `Target ${formatValue(kpi.target, kpi.unit)}` : kpi.score === null ? "No score" : `Score ${kpi.score.toFixed(1)}%`}</p>
          </div>
        </div>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        {reason ? <Badge variant="outline" className="h-5 text-[10px]">{reason}</Badge> : <span />}
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onDrilldown(kpi)} aria-label={`View ${kpi.label} progress and details`}>
          <ExternalLink className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function DepartmentCard({ department, onDrilldown }: { department: SupplyChainDepartment; onDrilldown: (kpi: SupplyChainKpi) => void }) {
  const statusTone = progressTone(department.score);
  const departmentReason = department.reason ? reasonLabels[department.reason] || department.reason : undefined;
  return (
    <Card className="h-full overflow-hidden rounded-lg">
      <CardHeader className="px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className={`flex items-center gap-2 text-lg ${statusTone.text}`}><DepartmentIcon departmentKey={department.key} className={statusTone.text} />{departmentLabels[department.key.toLowerCase()] || department.label}</CardTitle>
            <CardDescription className="mt-1">
              {department.included ? `Weight covered ${department.weightCovered.toFixed(0)}%` : departmentReason || "Not included in score"}
            </CardDescription>
          </div>
        </div>
        <div className="mt-3"><ScoreProgress score={department.score} compact /></div>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {department.kpis.map(kpi => <KpiRow key={kpi.key} kpi={kpi} onDrilldown={onDrilldown} />)}
      </CardContent>
    </Card>
  );
}

function DrilldownParameterInsights({ kpi, rows }: { kpi: SupplyChainKpi; rows: Record<string, unknown>[] }) {
  const parameterNames = /material-availability/.test(kpi.key) ? ["productName", "productDescription", "product", "productId", "productCode"] : /receiving-accuracy/.test(kpi.key) ? ["supplierName", "supplier", "supplierId"] : /supplier|purchase-order|procurement/.test(kpi.key) ? ["supplierName", "supplier", "supplierId"] : /loading-verification/.test(kpi.key) ? ["vehicleId", "vehicle", "plate", "tripId", "tripNo"] : /dispatch-coordination/.test(kpi.key) ? ["plannedDate", "planned_date", "status"] : /posting-timeliness/.test(kpi.key) ? ["branchName", "branch", "type", "documentType"] : /dispatch/.test(kpi.key) ? ["driver", "driverName", "vehiclePlate", "vehicle", "plate"] : /delivery/.test(kpi.key) ? ["customer", "customerName", "route", "routeName"] : /fleet/.test(kpi.key) ? ["vehicle", "vehiclePlate", "plate"] : /reconciliation/.test(kpi.key) ? ["customer", "customerName", "invoiceNo", "fromBranch", "toBranch", "transferNo"] : /recording|documentation/.test(kpi.key) ? ["customer", "customerName", "invoiceNo"] : [];
  const groups = new Map<string, { total: number; failed: number }>();
  rows.forEach(row => {
    const key = parameterNames.map(name => Object.keys(row).find(candidate => candidate.toLowerCase().replace(/[_-]/g, "") === name.toLowerCase().replace(/[_-]/g, ""))).find(Boolean);
    const group = key && row[key] !== null && row[key] !== undefined ? String(row[key]) : null;
    if (!group) return;
    const booleanKeys = /accuracy/.test(kpi.key) ? ["exact", "correct", "accurate"] : /material-availability/.test(kpi.key) ? ["available", "inStock"] : /loading-verification/.test(kpi.key) ? ["verified", "result"] : /posting-timeliness/.test(kpi.key) ? ["onTime", "posted"] : /delivery|dispatch/.test(kpi.key) ? ["onTime", "fulfilled", "received"] : /reconciliation/.test(kpi.key) ? ["cleared"] : /recording/.test(kpi.key) ? ["recorded"] : /documentation/.test(kpi.key) ? ["received"] : [];
    const booleanKey = Object.keys(row).find(candidate => booleanKeys.some(name => candidate.toLowerCase() === name.toLowerCase()));
    const daysLate = Object.keys(row).find(candidate => candidate.toLowerCase() === "dayslate");
    const booleanValue = booleanKey ? row[booleanKey] : undefined;
    const normalizedBoolean = typeof booleanValue === "boolean" ? booleanValue : typeof booleanValue === "number" ? booleanValue !== 0 : typeof booleanValue === "string" && /^(true|false|yes|no|1|0)$/i.test(booleanValue) ? /^(true|yes|1)$/i.test(booleanValue) : null;
    const lateValue = daysLate ? Number(row[daysLate]) : Number.NaN;
    const allocatedKey = Object.keys(row).find(candidate => candidate.toLowerCase() === "allocated");
    const receivedKey = Object.keys(row).find(candidate => candidate.toLowerCase() === "received");
    const allocated = allocatedKey ? Number(row[allocatedKey]) : Number.NaN;
    const received = receivedKey ? Number(row[receivedKey]) : Number.NaN;
    const availableKey = Object.keys(row).find(candidate => /available|inStock/i.test(candidate));
    const requiredKey = Object.keys(row).find(candidate => /required|planned|needed/i.test(candidate));
    const available = availableKey ? Number(row[availableKey]) : Number.NaN;
    const required = requiredKey ? Number(row[requiredKey]) : Number.NaN;
    const skuLinesKey = Object.keys(row).find(candidate => /skuLines/i.test(candidate) && !/exact|short|not/i.test(candidate));
    const exactSkuLinesKey = Object.keys(row).find(candidate => /exact.*skuLines|skuLines.*exact/i.test(candidate));
    const skuLines = skuLinesKey ? Number(row[skuLinesKey]) : Number.NaN;
    const exactSkuLines = exactSkuLinesKey ? Number(row[exactSkuLinesKey]) : Number.NaN;
    const passed = normalizedBoolean !== null ? normalizedBoolean : Number.isFinite(lateValue) ? lateValue <= 0 : Number.isFinite(allocated) && Number.isFinite(received) ? received >= allocated : Number.isFinite(available) && Number.isFinite(required) ? available >= required : Number.isFinite(skuLines) && Number.isFinite(exactSkuLines) ? exactSkuLines >= skuLines : null;
    if (passed === null) return;
    const current = groups.get(group) || { total: 0, failed: 0 };
    current.total += 1;
    if (!passed) current.failed += 1;
    groups.set(group, current);
  });
  const totalFailures = [...groups.values()].reduce((sum, group) => sum + group.failed, 0);
  const findings = [...groups.entries()].filter(([, group]) => group.total >= 2 && group.failed > 0).sort(([, a], [, b]) => b.failed - a.failed).slice(0, 5);
  if (!findings.length) {
    const hasParameterRows = rows.some(row => Object.keys(row).some(key => parameterNames.some(name => key.toLowerCase().replace(/[_-]/g, "") === name.toLowerCase().replace(/[_-]/g, ""))));
    if (!hasParameterRows) return null;
    return <Card className="border-muted bg-muted/20"><CardHeader className="pb-3"><CardTitle className="text-base">Parameter insights unavailable</CardTitle><CardDescription>The source returned parameter fields, but not enough outcome fields to calculate failures by group.</CardDescription></CardHeader></Card>;
  }
  return <Card className="border-primary/20 bg-primary/[0.02]"><CardHeader className="pb-3"><CardTitle className="text-base">Parameter insights</CardTitle><CardDescription>Grouped from all matching drill-down records. These are associations, not proof of causation.</CardDescription></CardHeader><CardContent className="divide-y p-0">{findings.map(([group, values]) => <div key={group} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div className="min-w-0"><p className="truncate font-semibold">{group}</p><p className="mt-1 text-sm text-muted-foreground">{values.failed} of {values.total} records unsuccessful · {(values.failed / values.total * 100).toFixed(1)}% failure rate</p></div><div className="flex shrink-0 items-center gap-4"><span className="text-xs text-muted-foreground">{totalFailures ? `${(values.failed / totalFailures * 100).toFixed(1)}% of misses` : ""}</span><Badge variant="outline">{values.failed} misses</Badge></div></div>)}</CardContent></Card>;
}

function DrilldownDialog({
  kpi,
  open,
  onOpenChange,
  data,
  loading,
  error,
  page,
  pageSize,
  onPageChange,
  from,
  to,
}: {
  kpi?: SupplyChainKpi;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data?: Record<string, unknown>;
  loading: boolean;
  error?: string;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  from: string;
  to: string;
}) {
  const [showTrend, setShowTrend] = useState(false);
  const [analysisRows, setAnalysisRows] = useState<Record<string, unknown>[]>([]);
  const [loadedAnalysisKey, setLoadedAnalysisKey] = useState("");
  const analysisKey = kpi?.drillDown ? `${kpi.key}:${from}:${to}` : "";
  useEffect(() => {
    if (!open || !kpi?.drillDown) return;
    const controller = new AbortController();
    fetchAllSupplyChainDrilldown(kpi.drillDown, from, to, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setAnalysisRows(result.rows); setLoadedAnalysisKey(analysisKey); } })
      .catch(() => { if (!controller.signal.aborted) setLoadedAnalysisKey(analysisKey); });
    return () => controller.abort();
  }, [analysisKey, from, kpi?.drillDown, open, to]);
  const analysisLoading = Boolean(open && analysisKey && loadedAnalysisKey !== analysisKey);
  const effectiveAnalysisRows = loadedAnalysisKey === analysisKey ? analysisRows : [];
  const extractRows = (value: unknown, depth = 0): Record<string, unknown>[] => {
    if (depth > 3 || value === null || value === undefined) return [];
    if (Array.isArray(value)) {
      return value.filter(item => item && typeof item === "object") as Record<string, unknown>[];
    }
    if (typeof value !== "object") return [];
    const record = value as Record<string, unknown>;
    const preferredKeys = ["items", "rows", "data", "purchaseOrders", "orders", "deliveries", "invoices", "vehicles", "plans", "trips", "lines", "counts", "consolidations", "checks", "badOrders", "records", "results", "content", "sections", "weeks"];
    for (const key of preferredKeys) {
      const result = extractRows(record[key], depth + 1);
      if (result.length) return result;
    }
    for (const [key, nested] of Object.entries(record)) {
      if (["filters", "errors", "total", "page", "pageSize"].includes(key)) continue;
      const result = extractRows(nested, depth + 1);
      if (result.length) return result;
    }
    return [];
  };
  const rows = extractRows(data);
  const visibleRows = rows.filter(row => {
    const isScoringSection = "pointsPossible" in row || "scorePercent" in row;
    if (!isScoringSection) return true;
    return row.scorePercent !== null && row.scorePercent !== undefined && Number(row.pointsPossible) > 0;
  });
  const hasParameterInsights = [...visibleRows, ...effectiveAnalysisRows].some(row => Object.keys(row).some(key => /supplier|customer|driver|vehicle|plate|route|invoice|trip|branch|transfer|product|material|type/i.test(key)));
  const columns = Array.from(new Set(visibleRows.flatMap(row => Object.keys(row))));
  const total = typeof data?.total === "number" ? data.total : 0;
  const currentPage = typeof data?.page === "number" ? data.page : page;
  const currentPageSize = typeof data?.pageSize === "number" ? data.pageSize : pageSize;
  const totalPages = Math.max(1, Math.ceil(total / currentPageSize));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[85vh] !w-[calc(100vw-2rem)] !max-w-[1600px] flex-col overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{kpi?.label || "KPI details"}</DialogTitle>
          <DialogDescription>
            {kpi?.reason ? reasonLabels[kpi.reason] || kpi.reason : "Rows behind this KPI for the selected period."}
          </DialogDescription>
        </DialogHeader>
        {kpi && <div className="grid items-start gap-4 lg:grid-cols-2"><div className={`${hasParameterInsights ? "" : "lg:col-span-2"} rounded-lg border bg-muted/20 p-4`}><div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">KPI progress</p><p className="mt-1 text-lg font-bold tabular-nums">{formatValue(kpi.value, kpi.unit)}</p></div><div className="text-right text-xs text-muted-foreground">Target<br /><span className="font-semibold text-foreground">{formatValue(kpi.target, kpi.unit)}</span></div></div><ScoreProgress score={kpi.score} target={kpi.target} targetUnit={kpi.unit} actualValue={kpi.value} direction={kpi.direction} /></div>{analysisLoading ? <Card className="border-primary/20 bg-primary/[0.02] p-4 text-sm text-muted-foreground">Analyzing all records for parameter insights…</Card> : <DrilldownParameterInsights kpi={kpi} rows={effectiveAnalysisRows} />}{(Array.isArray(data?.days) || Array.isArray(data?.weeks) || Boolean(trendDateKey(rows))) && <div className="lg:col-span-2"><Button variant="outline" className="w-full justify-center" onClick={() => setShowTrend(value => !value)}>{showTrend ? <ChevronUp className="mr-2 h-4 w-4" /> : <ChevronDown className="mr-2 h-4 w-4" />}{showTrend ? "Hide trend" : "Show trend"}</Button>{showTrend && <TrendPreview data={data} kpi={kpi} rows={rows} />}</div>}</div>}
        <div className="h-[min(40vh,360px)] min-h-[240px] flex-none overflow-auto rounded-md border">
          {loading && <div className="flex min-h-[180px] items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading details...</div>}
          {!loading && error && <div className="flex min-h-[180px] items-center justify-center p-6 text-center text-sm text-destructive">{error}</div>}
          {!loading && !error && visibleRows.length === 0 && <div className="flex min-h-[180px] items-center justify-center p-6 text-sm text-muted-foreground">No graded detail rows were returned.</div>}
          {!loading && !error && visibleRows.length > 0 && (
            <table className={`${columns.length <= 5 ? "w-full min-w-full" : "w-max min-w-[1100px]"} text-left text-sm`}>
              <thead className="sticky top-0 bg-muted/90 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>{columns.map(column => <th key={column} className="whitespace-nowrap px-3 py-2 font-semibold">{column.replace(/([a-z])([A-Z])/g, "$1 $2")}</th>)}</tr>
              </thead>
              <tbody>
                {visibleRows.map((row, index) => <tr key={index} className="border-t">{columns.map(column => <td key={column} className="whitespace-nowrap px-3 py-2">{displayCell(row[column], column)}</td>)}</tr>)}
              </tbody>
            </table>
          )}
        </div>
        {total > 0 && <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>Page {currentPage} of {totalPages} · {total.toLocaleString()} matching rows</span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" className="h-8 gap-1" disabled={loading || currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}><ChevronLeft className="h-3.5 w-3.5" /> Previous</Button>
            <Button variant="outline" size="sm" className="h-8 gap-1" disabled={loading || currentPage >= totalPages} onClick={() => onPageChange(currentPage + 1)}>Next <ChevronRight className="h-3.5 w-3.5" /></Button>
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  );
}

function displayCell(value: unknown, key?: string): string {
  if (value === null || value === undefined || value === "") return key && /score|percent/i.test(key) ? "Not graded" : "--";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const dateTimeMatch = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(text);
  if (!dateOnlyMatch && !dateTimeMatch) return text;

  const date = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(text);
  if (Number.isNaN(date.getTime())) return text;

  const datePart = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
  if (dateOnlyMatch) return datePart;

  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${datePart} at ${timePart}`;
}

export function SupplyChainKpiModule() {
  const {
    from,
    to,
    setFrom,
    setTo,
    summary,
    loading,
    error,
    refresh,
    selectedKpi,
    setSelectedKpi,
    openDrilldown,
    drilldown,
    drilldownPage,
    drilldownPageSize,
    changeDrilldownPage,
    drilldownLoading,
    drilldownError,
  } = useSupplyChainKpi();
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleDrilldown = (kpi: SupplyChainKpi) => {
    setSelectedKpi(kpi);
    setDialogOpen(true);
    void openDrilldown(kpi);
  };

  return (
    <div className="space-y-5 p-2 md:p-4">
      <div className="border-b pb-4">
        <div className="flex items-center justify-between gap-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
          <span>Rooch Holdings <span className="px-1.5 text-muted-foreground">×</span> Men2 Manufacturing</span>
          <span className="hidden tabular-nums text-muted-foreground sm:inline">{summary?.settingsVersion ? `v${summary.settingsVersion}` : "SCM"}</span>
        </div>
        <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">Supply Chain KPIs</h1>
            <p className="mt-3 text-sm text-muted-foreground md:text-base">Mother KPI: OTIF ≥ {summary?.overallTargetPercent?.toFixed(0) || "98"}% <span className="px-1.5">|</span> COO owns strategic supply planning <span className="px-1.5">|</span> Proposed departmental targets</p>
            {loading && summary && <Badge variant="outline" className="mt-3 gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Refreshing data</Badge>}
          </div>
         <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3 shadow-sm">
           <label className="grid gap-1 text-xs font-medium text-muted-foreground">From<input type="date" value={from} onChange={event => setFrom(event.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" /></label>
           <label className="grid gap-1 text-xs font-medium text-muted-foreground">To<input type="date" value={to} onChange={event => setTo(event.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" /></label>
           <Button asChild variant="outline" className="h-9"><Link href="/bia/scm/supply-chain-kpi/settings"><Settings2 className="mr-2 h-4 w-4" />Settings</Link></Button>
           <Button variant="outline" size="icon" className="h-9 w-9" onClick={refresh} disabled={loading} aria-label="Refresh KPIs"><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /></Button>
        </div>
      </div>
      </div>

      {error && <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
      {loading && !summary && <div className="flex min-h-[360px] items-center justify-center gap-2 rounded-xl border bg-card text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Loading Supply Chain KPIs...</div>}
      {!error && summary && (
        <>
           <div className="space-y-3 border-y py-3">
           <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
             <div className="flex items-baseline gap-3"><span className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">OTIF (Supply Chain)</span></div>
             <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground"><span>{summary.meetsTarget === true ? "Overall target met" : summary.meetsTarget === false ? "Overall target not met" : "Insufficient scored data"}</span><span>Coverage {summary.weightCovered.toFixed(0)}% · {summary.departmentsIncluded} of {summary.departmentsTotal} departments</span><span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{summary.from} to {summary.to}</span></div>
           </div>
           <div className="w-full"><ScoreProgress score={summary.overallScore} target={summary.overallTargetPercent} /></div>
           </div>
           <PerformanceInsights summary={summary} />
           <DetailedInsights summary={summary} onViewKpi={handleDrilldown} />
           <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {summary.departments.map(department => <DepartmentCard key={department.key} department={department} onDrilldown={handleDrilldown} />)}
          </div>
          <div className="space-y-2 border-t pt-3 text-xs text-muted-foreground"><p>* KPI detail opens the source transactions for the selected period. Scores exclude KPIs without a usable score and re-weight the remaining data.</p><Separator /><p className="font-medium uppercase tracking-[0.18em]">Strategic planning 2027 <span className="px-1.5">/</span> Systemize. Control. Optimize. Scale.</p></div>
        </>
      )}

      <DrilldownDialog kpi={selectedKpi} open={dialogOpen} onOpenChange={open => { setDialogOpen(open); if (!open) setSelectedKpi(undefined); }} data={drilldown} loading={drilldownLoading} error={drilldownError} page={drilldownPage} pageSize={drilldownPageSize} onPageChange={changeDrilldownPage} from={from} to={to} />
    </div>
  );
}

export default SupplyChainKpiModule;
