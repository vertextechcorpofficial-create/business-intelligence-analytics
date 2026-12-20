"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, BarChart3, Lightbulb, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SupplyChainKpi, SupplyChainSummary } from "./types";
import { fetchAllSupplyChainDrilldown } from "./api";
import { analyzeKpiParameters, generateParameterNarratives } from "./parameter-analysis";
import type { ParameterDataset } from "./parameter-data";
import { buildPerformanceInsights, type InsightSeverity } from "./insights";

type FindingCategory = "drivers" | "operations";
type FindingSeverity = "positive" | "warning" | "critical" | "informational";

interface DetailedFinding {
  category: FindingCategory;
  title: string;
  detail: string;
  evidence: string;
  recommendation?: string;
  kpi?: SupplyChainKpi;
  severity: FindingSeverity;
}

const severityLabels: Record<FindingSeverity, string> = { positive: "On track", warning: "Needs attention", critical: "High priority", informational: "For awareness" };
const severityRank: Record<FindingSeverity, number> = { critical: 0, warning: 1, informational: 2, positive: 3 };
const performanceSeverityLabels: Record<InsightSeverity, string> = { positive: "On track", informational: "For awareness", warning: "Needs attention", critical: "High priority" };

function severityClass(severity: FindingSeverity | InsightSeverity) {
  if (severity === "critical") return { border: "border-red-500/30 bg-red-500/5", icon: "text-red-600", badge: "border-red-500/30 bg-red-500/10 text-red-700" };
  if (severity === "warning") return { border: "border-orange-500/30 bg-orange-500/5", icon: "text-orange-600", badge: "border-orange-500/30 bg-orange-500/10 text-orange-700" };
  if (severity === "positive") return { border: "border-emerald-500/30 bg-emerald-500/5", icon: "text-emerald-600", badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" };
  return { border: "border-blue-500/30 bg-blue-500/5", icon: "text-blue-600", badge: "border-blue-500/30 bg-blue-500/10 text-blue-700" };
}

function buildParameterFindings(kpi: SupplyChainKpi, dataset: ParameterDataset, department: string): DetailedFinding[] {
  const analysis = analyzeKpiParameters(kpi, dataset);
  const narratives = generateParameterNarratives(kpi, analysis);
  return [
    { category: "drivers", title: `${kpi.label} contributing factors`, detail: `${department}: ${narratives.performance}`, evidence: `${analysis.records} source records reviewed. ${analysis.notes.join(" ")}`, recommendation: narratives.action, kpi, severity: "informational" },
    ...narratives.findings.slice(0, 3).map((finding, index) => ({ category: "drivers" as const, title: `${kpi.label} factor ${index + 1}`, detail: `${department}: ${finding}`, evidence: analysis.notes.join(" "), recommendation: narratives.action, kpi, severity: "informational" as const })),
  ];
}

function kpiName(kpi: SupplyChainKpi) { return kpi.label || kpi.key.replace(/[-_]/g, " "); }
function numericCount(counts: SupplyChainKpi["counts"], keys: string[]) {
  if (!counts) return null;
  const entry = Object.entries(counts).find(([key, value]) => keys.some(candidate => key.toLowerCase().includes(candidate.toLowerCase())) && typeof value === "number");
  return entry ? entry[1] as number : null;
}

function buildDetailedFindings(summary: SupplyChainSummary): DetailedFinding[] {
  const findings: DetailedFinding[] = [];
  const allKpis = summary.departments.flatMap(department => department.kpis.map(kpi => ({ department: department.label, kpi })));
  allKpis.map(item => {
    const total = numericCount(item.kpi.counts, ["total", "orders", "lines", "deliveries", "trips", "records", "invoices", "reports"]);
    const successful = numericCount(item.kpi.counts, ["ontime", "exact", "fulfilled", "complete", "resolved", "matched", "correct", "compliant", "recorded"]);
    const actualRate = total && successful !== null ? successful / total * 100 : null;
    const gap = actualRate !== null && item.kpi.target !== null && item.kpi.direction !== "AT_MOST" ? Math.max(0, item.kpi.target - actualRate) : 0;
    return { ...item, total, successful, actualRate, gap };
  }).filter(item => item.gap > 0).sort((a, b) => b.gap - a.gap).slice(0, 8).forEach(item => {
    findings.push({ category: "operations", title: `${kpiName(item.kpi)} needs attention`, detail: `${item.department}: ${item.successful} of ${item.total} records met the requirement (${item.actualRate?.toFixed(2)}%), below the ${item.kpi.target}% target.`, evidence: `${(item.total || 0) - (item.successful || 0)} records did not meet the requirement.`, recommendation: `Review ${kpiName(item.kpi).toLowerCase()} records by the available supplier, customer, product, vehicle, location, or reason fields.`, severity: item.gap >= 20 ? "critical" : "warning" });
  });
  return findings;
}

const categoryLabels: Record<FindingCategory, string> = { drivers: "Contributing factors", operations: "What happened" };
const categoryIcons: Record<FindingCategory, typeof BarChart3> = { drivers: BarChart3, operations: Target };

export function DetailedInsights({ summary, onViewKpi }: { summary: SupplyChainSummary; onViewKpi?: (kpi: SupplyChainKpi) => void }) {
  const [departmentKey, setDepartmentKey] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FindingCategory>("drivers");
  const [parameterFindings, setParameterFindings] = useState<DetailedFinding[]>([]);
  const [parameterLoading, setParameterLoading] = useState(false);
  const performanceInsights = buildPerformanceInsights(summary).filter(insight => ["executive", "department", "kpi"].includes(insight.category));
  const baseFindings = buildDetailedFindings(summary);
  const selectedDepartments = departmentKey === "all" ? summary.departments : summary.departments.filter(department => department.key === departmentKey);
  const priorityCards = useMemo(() => selectedDepartments.flatMap(department => department.kpis.map(kpi => ({ department, kpi, insight: performanceInsights.find(item => item.id === `kpi-performance-${department.key}-${kpi.key}`) }))).filter(item => item.insight).sort((a, b) => severityRank[(a.insight?.severity || "informational") as FindingSeverity] - severityRank[(b.insight?.severity || "informational") as FindingSeverity]), [selectedDepartments, performanceInsights]);
  const visibleCards = showAll ? priorityCards : priorityCards.slice(0, 6);
  const allFindings = [...baseFindings, ...parameterFindings];

  useEffect(() => {
    if (!open || parameterFindings.length || parameterLoading) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setParameterLoading(true);
      const supported = selectedDepartments.flatMap(department => department.kpis.filter(kpi => kpi.drillDown).map(kpi => ({ department: department.label, kpi })));
      return Promise.all(supported.map(async item => {
        try {
          const response = await fetchAllSupplyChainDrilldown(item.kpi.drillDown!, summary.from, summary.to);
          return buildParameterFindings(item.kpi, response, item.department);
        } catch {
          return [];
        }
      }));
    }).then(results => {
      if (!active || !results) return;
      setParameterFindings(results.flat());
      setParameterLoading(false);
    });
    return () => { active = false; };
  }, [open, parameterFindings.length, parameterLoading, selectedDepartments, summary.from, summary.to]);

  const departmentOverview = selectedDepartments.flatMap(department => department.kpis.filter(kpi => kpi.value !== null && kpi.target !== null && kpi.direction !== "AT_MOST" && kpi.value < kpi.target).map(kpi => kpiName(kpi)));
  return <>
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/20 pb-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Supply Chain Performance Insights</CardTitle><CardDescription className="mt-1">Management-friendly findings organized by department and prioritized KPI.</CardDescription></div><div className="flex items-center gap-2"><select aria-label="Filter insights by department" value={departmentKey} onChange={event => { setDepartmentKey(event.target.value); setShowAll(false); }} className="h-9 rounded-md border bg-background px-3 text-sm"><option value="all">All departments</option>{summary.departments.map(department => <option key={department.key} value={department.key}>{department.label}</option>)}</select><Button variant="outline" onClick={() => setOpen(true)}>View details</Button></div></div></CardHeader>
      <CardContent className="space-y-4 p-4">
        <div className="rounded-lg border bg-muted/20 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Department overview</p><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{departmentOverview.length ? `${selectedDepartments.map(department => department.label).join(", ")} performance is primarily challenged by ${departmentOverview.slice(0, 3).join(", ")}.` : "No below-target KPI concerns were identified in the selected department and period."}</p></div>
        <div className="grid gap-4 lg:grid-cols-2">{visibleCards.map(({ department, kpi, insight }) => { const style = severityClass(insight!.severity); const factors = parameterFindings.filter(finding => finding.kpi?.key === kpi.key).slice(0, 3); return <article key={`${department.key}-${kpi.key}`} className={`rounded-lg border p-4 ${style.border}`}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{department.label}</p><h3 className="mt-1 text-lg font-semibold">{insight!.title}</h3></div><Badge variant="outline" className={style.badge}>{performanceSeverityLabels[insight!.severity]}</Badge></div><p className="mt-3 text-sm leading-relaxed">{insight!.description}</p>{factors.length > 0 && <div className="mt-3 rounded-md bg-background/70 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contributing factors</p>{factors.map((factor, index) => <p key={`${factor.title}-${index}`} className="mt-1 text-sm text-muted-foreground">{factor.detail}</p>)}</div>}<p className="mt-3 rounded-md bg-background/70 p-3 text-sm"><span className="font-medium">Recommended action:</span> {insight!.recommendation || "Review the available KPI records and recorded reasons."}</p><div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => onViewKpi?.(kpi)} disabled={!onViewKpi}>View records</Button><Button variant="ghost" size="sm" onClick={() => setOpen(true)}>Calculation details</Button></div></article>; })}</div>
        {priorityCards.length > 6 && <Button variant="outline" className="w-full" onClick={() => setShowAll(value => !value)}>{showAll ? "Show priority findings" : `View all ${priorityCards.length} KPI insights`}</Button>}
        {!priorityCards.length && <p className="py-8 text-center text-sm text-muted-foreground">No KPI findings are available for this department and period.</p>}
      </CardContent>
    </Card>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] !w-[calc(100vw-2rem)] !max-w-[1400px] overflow-y-auto lg:!w-[92vw]"><DialogHeader><DialogTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Calculation Details</DialogTitle><DialogDescription>Supporting evidence and verified contributing factors for the selected period.</DialogDescription></DialogHeader><div className="flex flex-wrap gap-2">{(Object.keys(categoryLabels) as FindingCategory[]).map(key => { const Icon = categoryIcons[key]; return <Button key={key} variant={category === key ? "default" : "outline"} size="sm" onClick={() => setCategory(key)}><Icon className="mr-2 size-4" />{categoryLabels[key]}</Button>; })}</div>{parameterLoading && <p className="text-sm text-muted-foreground">Loading verified contributing factors...</p>}<div className="space-y-3">{allFindings.filter(finding => finding.category === category).map((finding, index) => { const style = severityClass(finding.severity); return <article key={`${finding.category}-${finding.title}-${finding.kpi?.key || "general"}-${index}`} className={`rounded-lg border p-4 ${style.border}`}><div className="flex items-start gap-3"><AlertCircle className={`mt-0.5 size-5 shrink-0 ${style.icon}`} /><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{finding.title}</h3><Badge variant="outline" className={style.badge}>{severityLabels[finding.severity]}</Badge></div><p className="mt-2 text-sm text-muted-foreground">{finding.detail}</p><p className="mt-3 text-xs text-muted-foreground">Calculation evidence: {finding.evidence}</p>{finding.recommendation && <p className="mt-3 rounded-md bg-background/70 p-2 text-sm"><span className="font-medium">Recommended action:</span> {finding.recommendation}</p>}{finding.kpi && onViewKpi && <Button variant="outline" size="sm" className="mt-3" onClick={() => onViewKpi(finding.kpi!)}>View records</Button>}</div></div></article>; })}{!parameterLoading && !allFindings.some(finding => finding.category === category) && <p className="py-8 text-center text-sm text-muted-foreground">No supporting findings are available.</p>}</div></DialogContent></Dialog>
  </>;
}
