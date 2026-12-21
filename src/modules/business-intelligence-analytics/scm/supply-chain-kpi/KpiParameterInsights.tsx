"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchAllSupplyChainDrilldown } from "./api";
import { analyzeKpiParameters, generateParameterNarratives } from "./parameter-analysis";
import type { ParameterAnalysis, ParameterDimension, ParameterGroup } from "./parameter-analysis";
import type { SupplyChainKpi } from "./types";

export function useKpiParameterAnalysis(kpi: SupplyChainKpi | undefined, from: string, to: string, open: boolean) {
  const key = kpi ? JSON.stringify([kpi.key, kpi.drillDown, kpi.target, kpi.direction, kpi.ruleDays, from, to]) : "";
  const [result, setResult] = useState<{ key: string; analysis?: ParameterAnalysis; error?: string }>();
  useEffect(() => {
    if (!open || !kpi?.drillDown) return;
    const controller = new AbortController();
    fetchAllSupplyChainDrilldown(kpi.drillDown, from, to, controller.signal)
      .then(dataset => { if (!controller.signal.aborted) setResult({ key, analysis: analyzeKpiParameters(kpi, dataset) }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "Could not load parameter records." }); });
    return () => controller.abort();
  }, [from, key, kpi, open, to]);
  const current = result?.key === key ? result : undefined;
  return { analysis: current?.analysis, error: current?.error, loading: Boolean(open && kpi?.drillDown && !current) };
}

function metric(value: number, unit: string) {
  if (unit === "PERCENT") return `${value.toFixed(2)}%`;
  if (unit === "DAYS") return `${value.toFixed(1)} days`;
  if (unit === "PESOS" || unit === "PESOS_PER_CASE") return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function comparisonLabel(dimension: ParameterDimension, best: boolean) {
  if (dimension.unit === "DAYS") return best ? "Shortest time" : "Longest time";
  if (dimension.unit === "PESOS" || dimension.unit === "PESOS_PER_CASE") return best ? (dimension.lower ? "Lowest cost" : "Highest value") : (dimension.lower ? "Highest cost" : "Lowest value");
  if (dimension.unit === "PERCENT") return best ? (dimension.lower ? "Lowest rate" : "Highest rate") : (dimension.lower ? "Highest rate" : "Lowest rate");
  return best ? "Best result" : "Needs attention";
}

function Highlight({ group, dimension, best }: { group: ParameterGroup; dimension: ParameterDimension; best: boolean }) {
  const Icon = best ? ArrowUpRight : ArrowDownRight;
  return <div className={`rounded-lg border p-3 ${best ? "border-emerald-500/30 bg-emerald-500/5" : "border-orange-500/30 bg-orange-500/5"}`}><p className={`flex items-center gap-1 text-xs font-semibold ${best ? "text-emerald-700 dark:text-emerald-300" : "text-orange-700 dark:text-orange-300"}`}><Icon className="size-3.5" />{comparisonLabel(dimension, best)}</p><p className="mt-2 break-words font-semibold">{group.label}</p><p className="mt-1 text-xs text-muted-foreground">{metric(group.value, dimension.unit)} · {group.records} record{group.records === 1 ? "" : "s"}</p></div>;
}

function Breakdown({ analysis, selectedDimension, onSelect }: { analysis: ParameterAnalysis; selectedDimension?: string; onSelect: (label: string) => void }) {
  const active = analysis.dimensions.find(dimension => dimension.label === selectedDimension) || analysis.dimensions[0];
  if (!active) return null;
  return <div className="space-y-3 rounded-lg border bg-background p-3"><div className="flex flex-wrap gap-1.5">{analysis.dimensions.map(dimension => <Button key={dimension.label} type="button" size="sm" variant={active.label === dimension.label ? "default" : "outline"} onClick={() => onSelect(dimension.label)}>{dimension.label}</Button>)}</div><div className="flex flex-wrap gap-2">{active.best && <Highlight group={active.best} dimension={active} best />}{active.worst && active.worst.key !== active.best?.key && <Highlight group={active.worst} dimension={active} best={false} />}</div><div className="max-h-64 overflow-auto rounded-md border"><table className="w-full min-w-[460px] text-left text-xs"><thead className="sticky top-0 bg-muted"><tr><th className="p-2 font-medium">{active.label}</th><th className="p-2 text-right font-medium">Records</th><th className="p-2 text-right font-medium">{active.method === "sum" ? "Total" : active.method === "mean" ? "Average" : "Measured rate"}</th>{active.method === "ratio" && active.unit === "PERCENT" && <th className="p-2 text-right font-medium">Miss share</th>}</tr></thead><tbody>{active.groups.map(group => <tr key={group.key} className="border-t"><td className="max-w-64 break-words p-2 font-medium">{group.label}</td><td className="p-2 text-right tabular-nums">{group.records}</td><td className="whitespace-nowrap p-2 text-right tabular-nums">{analysis.population === "misses" ? group.missed?.toLocaleString() ?? "-" : metric(group.value, active.unit)}{active.method === "ratio" && analysis.population !== "misses" && <span className="block text-[10px] text-muted-foreground">{group.earned.toLocaleString()} / {group.possible.toLocaleString()}</span>}</td>{active.method === "ratio" && active.unit === "PERCENT" && <td className="p-2 text-right tabular-nums">{group.failureShare === null ? "-" : `${group.failureShare.toFixed(1)}%`}</td>}</tr>)}</tbody></table></div></div>;
}

export function KpiParameterInsights({ analysis, kpi }: { analysis: ParameterAnalysis; kpi: SupplyChainKpi }) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [selectedDimension, setSelectedDimension] = useState<string>();
  const narratives = generateParameterNarratives(kpi, analysis);
  return <Card className="min-w-0 border-primary/20 bg-primary/[0.02]"><CardHeader className="pb-3"><CardTitle className="text-base">Parameter insights</CardTitle><CardDescription>{analysis.records.toLocaleString()} source records reviewed. Associations are not proof of cause.</CardDescription></CardHeader><CardContent className="space-y-3"><div className="space-y-2 rounded-lg border bg-background p-4"><div><p className="text-[11px] font-semibold uppercase tracking-wide text-primary">Performance finding</p><p className="mt-1 text-sm font-medium leading-relaxed">{narratives.performance}</p></div>{narratives.findings.length > 0 && <div className="border-t pt-2"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Parameter findings</p><ul className="mt-1 list-disc space-y-1 pl-5">{narratives.findings.map(finding => <li key={finding} className="text-sm text-muted-foreground">{finding}</li>)}</ul></div>}<div className="rounded-md bg-muted/50 p-3 text-sm"><p className="font-medium">Suggested next step</p><p className="mt-1 text-muted-foreground">{narratives.action}</p></div></div><Button type="button" variant="outline" className="w-full" onClick={() => setShowBreakdown(value => !value)}>{showBreakdown ? "Hide parameter breakdown" : "View parameter breakdown"}</Button>{showBreakdown && <Breakdown analysis={analysis} selectedDimension={selectedDimension} onSelect={setSelectedDimension} />}{analysis.notes.length > 0 && <div className="space-y-1 rounded-md bg-muted/40 p-3">{analysis.notes.map(note => <p key={note} className="flex items-start gap-2 text-xs text-muted-foreground"><Info className="mt-0.5 size-3 shrink-0" />{note}</p>)}</div>}</CardContent></Card>;
}

export function ParameterAnalysisNotice({ loading, error, analysis }: { loading: boolean; error?: string; analysis?: ParameterAnalysis }) {
  if (loading) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Analyzing all source pages for this KPI...</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">Parameter analysis could not load: {error}. The official KPI score and transaction table remain available.</p>;
  if (analysis && !analysis.dimensions.length) return <p className="text-sm text-muted-foreground">Parameter comparison unavailable: {analysis.notes.join(" ") || "No measured groups were returned."}</p>;
  return null;
}
