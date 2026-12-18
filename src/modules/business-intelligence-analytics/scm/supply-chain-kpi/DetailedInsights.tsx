"use client";

import { useState } from "react";
import { AlertCircle, BarChart3, Database, Lightbulb, SlidersHorizontal, Target, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SupplyChainKpi, SupplyChainSummary } from "./types";
import { fetchAllSupplyChainDrilldown } from "./api";

type FindingCategory = "drivers" | "operations" | "parameters" | "data";

interface DetailedFinding {
  category: FindingCategory;
  title: string;
  detail: string;
  evidence: string;
  recommendation?: string;
  kpi?: SupplyChainKpi;
  severity: "positive" | "warning" | "critical" | "informational";
}

function fieldValue(row: Record<string, unknown>, names: string[]) {
  const key = Object.keys(row).find(candidate => names.some(name => candidate.toLowerCase() === name.toLowerCase()));
  return key ? row[key] : undefined;
}

function parameterGroup(kpi: SupplyChainKpi, row: Record<string, unknown>) {
  const names = /supplier|purchase-order|procurement/.test(kpi.key) ? ["supplierName", "supplier", "supplierId"] : /dispatch/.test(kpi.key) ? ["driver", "driverName", "vehiclePlate", "vehicle", "plate"] : /delivery/.test(kpi.key) ? ["customer", "customerName", "route", "routeName"] : /fleet/.test(kpi.key) ? ["vehicle", "vehiclePlate", "plate"] : /reconciliation|recording|documentation/.test(kpi.key) ? ["customer", "customerName", "invoiceNo"] : [];
  const value = names.length ? names.map(name => fieldValue(row, [name])).find(item => item !== null && item !== undefined && String(item).trim()) : undefined;
  return value === undefined ? null : String(value);
}

function rowPassed(kpi: SupplyChainKpi, row: Record<string, unknown>): boolean | null {
  const booleanKeys = /accuracy/.test(kpi.key) ? ["exact", "correct", "accurate"] : /delivery|dispatch/.test(kpi.key) ? ["onTime", "fulfilled", "received"] : /reconciliation/.test(kpi.key) ? ["cleared"] : /recording/.test(kpi.key) ? ["recorded"] : /documentation/.test(kpi.key) ? ["received"] : [];
  const booleanValue = booleanKeys.map(key => fieldValue(row, [key])).find(value => typeof value === "boolean");
  if (typeof booleanValue === "boolean") return booleanValue;
  const daysLate = fieldValue(row, ["daysLate"]);
  if (typeof daysLate === "number") return daysLate <= 0;
  const difference = fieldValue(row, ["difference"]);
  if (typeof difference === "number") return difference === 0;
  return null;
}

function buildParameterFindings(kpi: SupplyChainKpi, rows: Record<string, unknown>[], department: string): DetailedFinding[] {
  const groups = new Map<string, { total: number; failed: number }>();
  rows.forEach(row => {
    const group = parameterGroup(kpi, row);
    const passed = rowPassed(kpi, row);
    if (!group || passed === null) return;
    const current = groups.get(group) || { total: 0, failed: 0 };
    current.total += 1;
    if (!passed) current.failed += 1;
    groups.set(group, current);
  });
  const totalFailures = [...groups.values()].reduce((sum, group) => sum + group.failed, 0);
  const grouped = [...groups.entries()].filter(([, group]) => group.total >= 2 && group.failed > 0).sort(([, a], [, b]) => b.failed - a.failed).slice(0, 5);
  if (!grouped.length) return [];
  const details = grouped.map(([group, values]) => `${group}: ${values.failed}/${values.total} unsuccessful (${(values.failed / values.total * 100).toFixed(1)}%)`);
  const evidence = grouped.map(([group, values]) => `${group} represents ${(totalFailures ? values.failed / totalFailures * 100 : 0).toFixed(1)}% of grouped failures`).join(" · ");
  const highestShare = totalFailures ? grouped[0][1].failed / totalFailures * 100 : 0;
  return [{ category: "parameters", title: `${kpiName(kpi)} parameter analysis`, detail: `${department}: ${details.join(" · ")}.`, evidence, recommendation: `Review these ${kpiName(kpi).toLowerCase()} groups by date, status, and recorded reason.`, kpi, severity: highestShare >= 30 ? "critical" : "warning" }];
}

function kpiAttainment(kpi: SupplyChainKpi) {
  if (kpi.value !== null && kpi.target !== null && kpi.target > 0 && kpi.direction !== "TRACK_ONLY") {
    return kpi.direction === "AT_MOST" ? (kpi.value === 0 ? 100 : (kpi.target / kpi.value) * 100) : (kpi.value / kpi.target) * 100;
  }
  return kpi.score;
}

function kpiName(kpi: SupplyChainKpi) {
  return kpi.label || kpi.key.replace(/[-_]/g, " ");
}

function numericCount(counts: SupplyChainKpi["counts"], keys: string[]) {
  if (!counts) return null;
  const entry = Object.entries(counts).find(([key, value]) => keys.some(candidate => key.toLowerCase().includes(candidate)) && typeof value === "number");
  return entry ? entry[1] as number : null;
}

function buildDetailedFindings(summary: SupplyChainSummary): DetailedFinding[] {
  const findings: DetailedFinding[] = [];
  const allKpis = summary.departments.flatMap(department => department.kpis.map(kpi => ({ department: department.label, kpi })));

  allKpis
    .map(item => {
      const attainment = kpiAttainment(item.kpi);
      const lostWeight = item.kpi.weight > 0 && attainment !== null && attainment !== undefined ? item.kpi.weight * Math.max(0, 1 - Math.min(100, attainment) / 100) : 0;
      return { ...item, attainment, lostWeight };
    })
    .filter(item => item.lostWeight > 0)
    .sort((a, b) => b.lostWeight - a.lostWeight)
    .slice(0, 6)
    .forEach(item => findings.push({ category: "drivers", title: `${kpiName(item.kpi)} is holding back performance`, detail: `${item.department} could improve its score most by reviewing this KPI first.`, evidence: `Attainment ${item.attainment?.toFixed(1)}% · Weight ${item.kpi.weight} · Target ${item.kpi.target ?? "-"}`, recommendation: `Review the underlying ${kpiName(item.kpi).toLowerCase()} records and the largest missed-result groups.`, severity: item.lostWeight >= 10 ? "critical" : "warning" }));

  allKpis.forEach(({ department, kpi }) => {
    const total = numericCount(kpi.counts, ["total", "orders", "lines", "deliveries", "trips", "records", "invoices", "reports"]);
    const successful = numericCount(kpi.counts, ["ontime", "onTime", "exact", "fulfilled", "complete", "resolved", "matched", "correct", "compliant", "recorded"]);
    if (total === null || successful === null || total <= 0 || successful > total) return;
    const actualRate = successful / total * 100;
    const targetGap = kpi.direction === "AT_LEAST" && kpi.target !== null ? Math.max(0, kpi.target - actualRate) : null;
    const needed = kpi.direction === "AT_LEAST" && kpi.target !== null ? Math.max(0, Math.ceil((kpi.target / 100) * total) - successful) : null;
    const missed = total - successful;
    const severity = targetGap === null ? (actualRate >= 85 ? "positive" : "warning") : targetGap >= 30 ? "critical" : targetGap > 0 ? "warning" : "positive";
    findings.push({ category: "operations", title: `${kpiName(kpi)} performance`, detail: `${department}: ${successful} of ${total} records met the measure (${actualRate.toFixed(2)}%), against a ${kpi.target ?? "configured"} target.`, evidence: targetGap === null ? `Missed or unsuccessful records: ${missed}` : `Target gap: ${targetGap.toFixed(2)} percentage points · Missed records: ${missed} · Recovery at this volume: ${needed} more successful records`, recommendation: `Review the ${kpiName(kpi).toLowerCase()} records by date, location, supplier, route, and verified delay reason.`, severity });
  });

  allKpis.forEach(({ department, kpi }) => {
    const parameters = Object.entries(kpi.counts || {}).filter(([, value]) => typeof value === "number") as [string, number][];
    if (!parameters.length) return;
    const total = numericCount(kpi.counts, ["total", "orders", "lines", "deliveries", "trips", "records", "invoices", "reports"]);
    const successful = numericCount(kpi.counts, ["ontime", "exact", "fulfilled", "complete", "resolved", "matched", "correct", "compliant", "recorded"]);
    const measuredRate = total && successful !== null ? successful / total * 100 : null;
    const parameterText = parameters.map(([key, value]) => `${key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ")} ${value}`).join(" · ");
    findings.push({ category: "parameters", title: `${kpiName(kpi)} parameters`, detail: `${department}: ${parameterText}.`, evidence: measuredRate === null ? `Actual ${kpi.value ?? "-"} · Target ${kpi.target ?? "-"} · Weight ${kpi.weight}` : `Measured success rate ${measuredRate.toFixed(2)}% from ${successful} of ${total} records`, recommendation: `Review the returned ${parameters.map(([key]) => key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()).join(", ")} fields and compare them across the selected period.`, severity: measuredRate !== null && kpi.target !== null && measuredRate < kpi.target ? "warning" : "informational" });
  });

  const missingKpis = allKpis.filter(({ kpi }) => kpi.reason === "NO_DATA" || kpi.reason === "NOT_BUILT");
  if (missingKpis.length) findings.push({ category: "data", title: "Some KPI data is missing", detail: `${missingKpis.length} KPI${missingKpis.length === 1 ? " is" : "s are"} unavailable or have no usable data for this period.`, evidence: missingKpis.slice(0, 5).map(item => `${item.department}: ${kpiName(item.kpi)}`).join(" · "), severity: "informational" });
  findings.push({ category: "data", title: "People and supplier details are not available", detail: "The current data does not reliably identify who or which supplier is responsible for each result.", evidence: "More detailed source assignments are needed before showing responsibility-level findings.", severity: "informational" });
  return findings;
}

const categoryLabels: Record<FindingCategory, string> = { drivers: "What is affecting results", operations: "What happened", parameters: "KPI parameters", data: "Data notes" };
const categoryIcons: Record<FindingCategory, typeof BarChart3> = { drivers: BarChart3, operations: Target, parameters: SlidersHorizontal, data: Database };
const severityLabels: Record<DetailedFinding["severity"], string> = { positive: "On track", warning: "Needs attention", critical: "High priority", informational: "For awareness" };

export function DetailedInsights({ summary, onViewKpi }: { summary: SupplyChainSummary; onViewKpi?: (kpi: SupplyChainKpi) => void }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FindingCategory>("drivers");
  const [parameterFindings, setParameterFindings] = useState<DetailedFinding[]>([]);
  const [parameterLoading, setParameterLoading] = useState(false);
  const findings = buildDetailedFindings(summary);
  const preview = findings.filter(finding => finding.category === "drivers").slice(0, 3);
  const allFindings = [...findings, ...parameterFindings];
  async function loadParameterFindings() {
    if (parameterLoading || parameterFindings.length) return;
    setParameterLoading(true);
    const supported = summary.departments.flatMap(department => department.kpis.filter(kpi => kpi.drillDown).map(kpi => ({ department: department.label, kpi })));
    const results = await Promise.all(supported.map(async item => {
      try {
        const response = await fetchAllSupplyChainDrilldown(item.kpi.drillDown!, summary.from, summary.to);
        return buildParameterFindings(item.kpi, response.rows, item.department);
      } catch {
        return [];
      }
    }));
    setParameterFindings(results.flat());
    setParameterLoading(false);
  }
  function selectCategory(next: FindingCategory) {
    setCategory(next);
    if (next === "parameters") void loadParameterFindings();
  }
  return <>
    <Card><CardHeader className="border-b bg-muted/20 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Detailed Insights</CardTitle><CardDescription className="mt-1">Plain-language explanations of what is affecting results and what the available data shows.</CardDescription></div><Button variant="outline" onClick={() => setOpen(true)}>Open detailed insights</Button></div></CardHeader><CardContent className="grid gap-3 p-4 md:grid-cols-3">{preview.length ? preview.map(finding => <div key={finding.title} className="rounded-lg border p-3"><p className="font-medium">{finding.title}</p><p className="mt-1 text-sm text-muted-foreground">{finding.detail}</p></div>) : <p className="text-sm text-muted-foreground">No performance issues were identified for this period.</p>}</CardContent></Card>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] w-[96vw] max-w-6xl overflow-y-auto"><DialogHeader><DialogTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Detailed Performance Insights</DialogTitle><DialogDescription>Plain-language findings based on the selected KPI results and available transaction counts.</DialogDescription></DialogHeader><div className="flex flex-wrap gap-2">{(Object.keys(categoryLabels) as FindingCategory[]).map(key => { const Icon = categoryIcons[key]; return <Button key={key} variant={category === key ? "default" : "outline"} size="sm" onClick={() => selectCategory(key)}><Icon className="mr-2 size-4" />{categoryLabels[key]}</Button>; })}</div>{parameterLoading && <p className="text-sm text-muted-foreground">Analyzing all available paginated records. This may take a moment…</p>}<div className="space-y-3">{allFindings.filter(finding => finding.category === category).map(finding => <article key={`${finding.category}-${finding.title}`} className="rounded-lg border bg-card p-4"><div className="flex items-start gap-3"><AlertCircle className="mt-0.5 size-5 shrink-0 text-primary" /><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{finding.title}</h3><Badge variant="outline">{severityLabels[finding.severity]}</Badge></div><p className="mt-2 text-sm text-muted-foreground">{finding.detail}</p><p className="mt-3 text-xs text-muted-foreground">More detail: {finding.evidence}</p>{finding.recommendation && <p className="mt-3 rounded-md bg-muted/40 p-2 text-sm"><span className="font-medium">Suggested next step:</span> {finding.recommendation}</p>}{finding.kpi && onViewKpi && <Button variant="outline" size="sm" className="mt-3" onClick={() => onViewKpi(finding.kpi!)}>View records</Button>}</div></div></article>)}{!parameterLoading && !allFindings.some(finding => finding.category === category) && <p className="py-8 text-center text-sm text-muted-foreground">No findings in this category for the selected period.</p>}</div><p className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="size-3.5" />People, supplier, and warehouse responsibility details require verified assignments from the source data.</p></DialogContent></Dialog>
  </>;
}
