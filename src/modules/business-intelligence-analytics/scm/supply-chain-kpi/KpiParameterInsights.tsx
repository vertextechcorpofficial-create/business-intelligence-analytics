"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Info, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchAllSupplyChainDrilldown } from "./api";
import { analyzeKpiParameters } from "./parameter-analysis";
import type { ParameterAnalysis, ParameterDimension, ParameterGroup } from "./parameter-analysis";
import type { SupplyChainKpi } from "./types";

export function useKpiParameterAnalysis(kpi: SupplyChainKpi | undefined, from: string, to: string, open: boolean) {
  const key = kpi ? JSON.stringify([kpi.key, kpi.drillDown, kpi.target, kpi.direction, kpi.ruleDays, from, to]) : "";
  const [result, setResult] = useState<{ key: string; analysis?: ParameterAnalysis; error?: string }>();
  useEffect(() => {
    if (!open || !kpi?.drillDown) return;
    const controller = new AbortController();
    fetchAllSupplyChainDrilldown(kpi.drillDown, from, to, controller.signal)
      .then(dataset => {
        if (!controller.signal.aborted) setResult({ key, analysis: analyzeKpiParameters(kpi, dataset) });
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "Could not load parameter records." });
      });
    return () => controller.abort();
  }, [from, key, kpi, open, to]);
  const current = result?.key === key ? result : undefined;
  return {
    analysis: current?.analysis,
    error: current?.error,
    loading: Boolean(open && kpi?.drillDown && !current),
  };
}

function metric(value: number, unit: string) {
  if (unit === "PERCENT") return `${value.toFixed(2)}%`;
  if (unit === "DAYS") return `${value.toFixed(1)} days`;
  if (unit === "PESOS" || unit === "PESOS_PER_CASE") return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function Highlight({ group, dimension, best }: { group: ParameterGroup; dimension: ParameterDimension; best: boolean }) {
  const Icon = best ? ArrowUpRight : ArrowDownRight;
  return <div className={`min-w-0 rounded-md border px-3 py-2 ${best ? "border-emerald-500/25 bg-emerald-500/5" : "border-orange-500/25 bg-orange-500/5"}`}>
    <p className={`flex items-center gap-1 text-xs font-medium ${best ? "text-emerald-700 dark:text-emerald-300" : "text-orange-700 dark:text-orange-300"}`}><Icon className="size-3.5" />{dimension.method === "sum" ? best === dimension.lower ? "Lower total" : "Higher total" : best ? "Best measured result" : "Needs the most attention"}</p>
    <p className="mt-1 break-words text-sm font-semibold">{group.label}</p>
    <p className="text-xs text-muted-foreground">{metric(group.value, dimension.unit)} · {group.records} source record{group.records === 1 ? "" : "s"}</p>
  </div>;
}

export function KpiParameterInsights({ analysis }: { analysis: ParameterAnalysis }) {
  const [selectedDimension, setSelectedDimension] = useState<string>();
  const active = analysis.dimensions.find(dimension => dimension.label === selectedDimension) || analysis.dimensions[0];
  return <Card className="max-h-[50vh] min-w-0 overflow-y-auto border-primary/20 bg-primary/[0.02]">
    <CardHeader className="pb-3">
      <CardTitle className="text-base">Parameter insights</CardTitle>
      <CardDescription>{analysis.measure}. {analysis.records.toLocaleString()} source records reviewed. Each parameter is compared separately; associations are not proof of cause.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {analysis.dimensions.length > 1 && <nav aria-label="Parameter breakdowns" className="flex flex-wrap gap-1.5">{analysis.dimensions.map(dimension => <Button key={dimension.label} type="button" size="sm" variant={active?.label === dimension.label ? "default" : "outline"} aria-pressed={active?.label === dimension.label} onClick={() => setSelectedDimension(dimension.label)}>{dimension.label}</Button>)}</nav>}
      {(active ? [active] : []).map(dimension => <section key={dimension.label} className="space-y-3 border-t pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">By {dimension.label.toLowerCase()}</h3><Badge variant="outline">{dimension.groups.length} group{dimension.groups.length === 1 ? "" : "s"}</Badge></div>
        {dimension.best && dimension.worst ? <div className="grid gap-2 sm:grid-cols-2"><Highlight group={dimension.best} dimension={dimension} best /><Highlight group={dimension.worst} dimension={dimension} best={false} /></div> : <p className="text-xs text-muted-foreground">{dimension.ties ? "All comparable groups have the same measured result; there is no distinct best or worst." : dimension.groups.length === 1 ? "Only one group is available; no best/worst comparison is possible." : "Best/worst rankings need complete, all-outcome data and at least two records per group (or one vehicle/audit observation)."}</p>}
        <div className="max-h-64 overflow-auto rounded-md border bg-background">
          <table className="w-full min-w-[460px] text-left text-xs">
            <thead className="sticky top-0 bg-muted"><tr><th className="p-2 font-medium">{dimension.label}</th><th className="p-2 text-right font-medium">Records</th><th className="p-2 text-right font-medium">{analysis.population === "misses" ? "Recorded missed units" : dimension.method === "sum" ? "Total amount" : dimension.method === "mean" ? "Average" : "Measured rate"}</th>{dimension.method === "ratio" && dimension.unit === "PERCENT" && <th className="p-2 text-right font-medium">Share of missed units</th>}</tr></thead>
            <tbody>{dimension.groups.map(group => <tr key={group.key} className="border-t"><td className="max-w-64 break-words p-2 font-medium">{group.label}</td><td className="p-2 text-right tabular-nums">{group.records}{group.records < 2 && <span className="block text-[10px] text-muted-foreground">Single observation</span>}</td><td className="whitespace-nowrap p-2 text-right tabular-nums">{analysis.population === "misses" ? group.missed?.toLocaleString() ?? "-" : metric(group.value, dimension.unit)}{dimension.method === "ratio" && analysis.population !== "misses" && <span className="block text-[10px] text-muted-foreground">{group.earned.toLocaleString()} / {group.possible.toLocaleString()}</span>}</td>{dimension.method === "ratio" && dimension.unit === "PERCENT" && <td className="p-2 text-right tabular-nums">{group.failureShare === null ? "No missed units" : `${group.failureShare.toFixed(1)}%`}</td>}</tr>)}</tbody>
          </table>
        </div>
        {dimension.excluded > 0 && <p className="text-xs text-muted-foreground">{dimension.excluded} measured records have no {dimension.label.toLowerCase()} assignment and are excluded from this breakdown.</p>}
        <p className="text-xs text-muted-foreground">{dimension.lower ? "Lower" : "Higher"} measured values are better{dimension.method === "sum" ? " for this amount comparison; totals also depend on volume" : ""}. Shares use missed units within this parameter only; do not add shares across different parameters.</p>
      </section>)}
      {analysis.notes.length > 0 && <div className="space-y-2 rounded-md bg-muted/40 p-3">{analysis.notes.map(note => <p key={note} className="flex items-start gap-2 text-xs text-muted-foreground"><Info className="mt-0.5 size-3 shrink-0" />{note}</p>)}</div>}
    </CardContent>
  </Card>;
}

export function ParameterAnalysisNotice({ loading, error, analysis }: { loading: boolean; error?: string; analysis?: ParameterAnalysis }) {
  if (loading) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Analyzing all source pages for this KPI...</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">Parameter analysis could not load: {error}. The official KPI score and transaction table remain available.</p>;
  if (analysis && !analysis.dimensions.length) return <p className="text-sm text-muted-foreground">Parameter comparison unavailable: {analysis.notes.join(" ") || "No measured groups were returned."}</p>;
  return null;
}
