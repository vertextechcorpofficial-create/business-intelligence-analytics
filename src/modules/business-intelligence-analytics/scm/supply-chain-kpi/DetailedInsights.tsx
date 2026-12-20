"use client";

import { useState } from "react";
import { AlertCircle, BarChart3, Lightbulb, SlidersHorizontal, Target, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SupplyChainKpi, SupplyChainSummary } from "./types";
import { fetchAllSupplyChainDrilldown } from "./api";
import { analyzeKpiParameters, generateParameterNarratives } from "./parameter-analysis";
import type { ParameterDataset } from "./parameter-data";
import { buildPerformanceInsights, type InsightSeverity } from "./insights";

type FindingCategory = "drivers" | "operations" | "parameters";

interface DetailedFinding {
  category: FindingCategory;
  title: string;
  detail: string;
  evidence: string;
  recommendation?: string;
  kpi?: SupplyChainKpi;
  severity: "positive" | "warning" | "critical" | "informational";
}

function buildParameterFindings(kpi: SupplyChainKpi, dataset: ParameterDataset, department: string): DetailedFinding[] {
  const analysis = analyzeKpiParameters(kpi, dataset);
  const narratives = generateParameterNarratives(kpi, analysis);
  return [
    { category: "parameters", title: `${kpi.label} performance`, detail: `${department}: ${narratives.performance}`, evidence: `${analysis.records} source records reviewed. ${analysis.notes.join(" ")}`, recommendation: narratives.action, kpi, severity: "informational" as const },
    ...narratives.findings.slice(0, 3).map((finding, index) => ({ category: "parameters" as const, title: `${kpi.label} finding ${index + 1}`, detail: `${department}: ${finding}`, evidence: analysis.notes.join(" "), recommendation: narratives.action, kpi, severity: "informational" as const })),
  ];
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

  return findings;
}

const categoryLabels: Record<FindingCategory, string> = { drivers: "What is affecting results", operations: "What happened", parameters: "KPI parameters" };
const categoryIcons: Record<FindingCategory, typeof BarChart3> = { drivers: BarChart3, operations: Target, parameters: SlidersHorizontal };
const severityLabels: Record<DetailedFinding["severity"], string> = { positive: "On track", warning: "Needs attention", critical: "High priority", informational: "For awareness" };
const performanceSeverityLabels: Record<InsightSeverity, string> = { positive: "On track", informational: "For awareness", warning: "Needs attention", critical: "High priority" };

export function DetailedInsights({ summary, onViewKpi }: { summary: SupplyChainSummary; onViewKpi?: (kpi: SupplyChainKpi) => void }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FindingCategory>("drivers");
  const [parameterFindings, setParameterFindings] = useState<DetailedFinding[]>([]);
  const [parameterLoading, setParameterLoading] = useState(false);
  const findings = buildDetailedFindings(summary);
  const performanceInsights = buildPerformanceInsights(summary)
    .filter(insight => ["executive", "department", "kpi"].includes(insight.category))
    .sort((a, b) => (a.category === "executive" ? -2 : a.category === "kpi" ? -1 : 0) - (b.category === "executive" ? -2 : b.category === "kpi" ? -1 : 0))
    .slice(0, 5);
  const allFindings = [...findings, ...parameterFindings];
  async function loadParameterFindings() {
    if (parameterLoading || parameterFindings.length) return;
    setParameterLoading(true);
    const supported = summary.departments.flatMap(department => department.kpis.filter(kpi => kpi.drillDown).map(kpi => ({ department: department.label, kpi })));
    const results = await Promise.all(supported.map(async item => {
      try {
        const response = await fetchAllSupplyChainDrilldown(item.kpi.drillDown!, summary.from, summary.to);
        return buildParameterFindings(item.kpi, response, item.department);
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
     <Card><CardHeader className="border-b bg-muted/20 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Performance Insights</CardTitle><CardDescription className="mt-1">Plain-language, rule-based findings for the selected reporting period.</CardDescription></div><Button variant="outline" onClick={() => setOpen(true)}>View breakdown</Button></div></CardHeader><CardContent className="space-y-3 p-4">{performanceInsights.length ? performanceInsights.map(insight => <article key={insight.id} className="rounded-lg border bg-card p-4"><div className="flex items-start gap-3"><AlertCircle className={`mt-0.5 size-5 shrink-0 ${insight.severity === "critical" ? "text-red-600" : insight.severity === "warning" ? "text-orange-600" : insight.severity === "positive" ? "text-emerald-600" : "text-blue-600"}`} /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{insight.title}</h3><Badge variant="outline">{performanceSeverityLabels[insight.severity]}</Badge></div><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{insight.description}</p>{insight.recommendation && <p className="mt-3 rounded-md bg-muted/40 p-2 text-sm"><span className="font-medium">Suggested action:</span> {insight.recommendation}</p>}</div></div></article>) : <p className="text-sm text-muted-foreground">No performance findings were identified for this period.</p>}</CardContent></Card>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] !w-[calc(100vw-2rem)] !max-w-[1400px] overflow-y-auto lg:!w-[92vw]"><DialogHeader><DialogTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Detailed Performance Insights</DialogTitle><DialogDescription>Plain-language findings based on the selected KPI results and available transaction counts.</DialogDescription></DialogHeader><div className="flex flex-wrap gap-2">{(Object.keys(categoryLabels) as FindingCategory[]).map(key => { const Icon = categoryIcons[key]; return <Button key={key} variant={category === key ? "default" : "outline"} size="sm" onClick={() => selectCategory(key)}><Icon className="mr-2 size-4" />{categoryLabels[key]}</Button>; })}</div>{parameterLoading && <p className="text-sm text-muted-foreground">Analyzing all available paginated records. This may take a moment…</p>}<div className="space-y-3">{allFindings.filter(finding => finding.category === category).map((finding, index) => <article key={`${finding.category}-${finding.title}-${finding.kpi?.key || "general"}-${index}`} className="rounded-lg border bg-card p-4"><div className="flex items-start gap-3"><AlertCircle className={`mt-0.5 size-5 shrink-0 ${finding.severity === "critical" ? "text-red-600" : finding.severity === "warning" ? "text-orange-600" : finding.severity === "positive" ? "text-emerald-600" : "text-blue-600"}`} /><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{finding.title}</h3><Badge variant="outline" className={finding.severity === "critical" ? "border-red-500/30 bg-red-500/10 text-red-700" : finding.severity === "warning" ? "border-orange-500/30 bg-orange-500/10 text-orange-700" : finding.severity === "positive" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" : "border-blue-500/30 bg-blue-500/10 text-blue-700"}>{severityLabels[finding.severity]}</Badge></div><p className="mt-2 text-sm text-muted-foreground">{finding.detail}</p><p className="mt-3 text-xs text-muted-foreground">More detail: {finding.evidence}</p>{finding.recommendation && <p className="mt-3 rounded-md bg-muted/40 p-2 text-sm"><span className="font-medium">Suggested next step:</span> {finding.recommendation}</p>}{finding.kpi && onViewKpi && <Button variant="outline" size="sm" className="mt-3" onClick={() => onViewKpi(finding.kpi!)}>View records</Button>}</div></div></article>)}{!parameterLoading && !allFindings.some(finding => finding.category === category) && <p className="py-8 text-center text-sm text-muted-foreground">No findings in this category for the selected period.</p>}</div><p className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="size-3.5" />People, supplier, and warehouse responsibility details require verified assignments from the source data.</p></DialogContent></Dialog>
  </>;
}
