"use client";

import { ArrowUpRight, CalendarDays, CircleAlert, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useSupplyChainKpi } from "../scm/supply-chain-kpi/hooks/useSupplyChainKpi";

function ScoreCard({
  title,
  accent,
  score,
  target,
  description,
  children,
}: {
  title: string;
  accent: string;
  score?: number | null;
  target?: number | null;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="min-h-[360px] overflow-hidden">
      <div className={`h-1.5 ${accent}`} />
      <CardHeader className="pb-4">
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {score !== undefined ? (
          <>
            <div className="flex items-end justify-between gap-4">
              <span className="text-4xl font-bold tabular-nums">{score === null ? "--" : `${score.toFixed(1)}%`}</span>
              <span className="text-sm text-muted-foreground">Target {target === null || target === undefined ? "--" : `${target.toFixed(1)}%`}</span>
            </div>
            <Progress value={score ?? 0} className="mt-4 h-2" />
            <div className="mt-6 space-y-3">{children}</div>
          </>
        ) : (
          <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-dashed bg-muted/20 p-6 text-center text-sm text-muted-foreground">{description}</div>
        )}
      </CardContent>
    </Card>
  );
}

export function BiaExecutiveDashboardModule() {
  const { from, to, setFrom, setTo, summary, loading, error, refresh } = useSupplyChainKpi();
  const supplyChain = summary?.overallScore ?? null;
  const supplyChainTarget = summary?.overallTargetPercent ?? null;

  return (
    <div className="space-y-6 p-2 md:p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary"><span>BIA Intelligence</span><ArrowUpRight className="h-3.5 w-3.5" /><span>Executive View</span></div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">BIA Executive Dashboard</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Cross-functional scorecard for executive review. Department cards only display connected, measured sources.</p>
          {loading && summary && <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Refreshing data</p>}
        </div>
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3 shadow-sm">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">From<input type="date" value={from} onChange={event => setFrom(event.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" /></label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">To<input type="date" value={to} onChange={event => setTo(event.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" /></label>
          <Button variant="outline" size="icon" className="h-9 w-9" onClick={refresh} disabled={loading} aria-label="Refresh executive dashboard"><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /></Button>
        </div>
      </div>

      {error && <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
      {loading && !summary && <div className="flex min-h-[360px] items-center justify-center gap-2 rounded-xl border bg-card text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Loading executive scorecard...</div>}
      {!error && summary && (
        <>
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-4 w-4" />{summary.from} to {summary.to}<span className="ml-auto">Coverage {summary.weightCovered.toFixed(0)}%</span></div>
          <div className="grid gap-5 xl:grid-cols-3">
            <ScoreCard title="Supply Chain" accent="bg-blue-500" score={supplyChain} target={supplyChainTarget} description="OTIF (Supply Chain)">
              {summary.departments.map(department => <div key={department.key} className="flex items-center justify-between gap-3 text-sm"><span className="truncate text-muted-foreground">{department.label}</span><span className="font-semibold tabular-nums">{department.score === null ? "--" : `${department.score.toFixed(1)}%`}</span></div>)}
            </ScoreCard>
            <ScoreCard title="Manufacturing" accent="bg-amber-500" description="Manufacturing KPI source is not connected to the supplied API contract." />
            <ScoreCard title="R&D" accent="bg-emerald-500" description="R&D KPI source is not connected to the supplied API contract." />
          </div>
          <p className="text-sm text-muted-foreground">Select Supply Chain KPIs for KPI-level values, reasons, counts, and source transaction drill-downs.</p>
        </>
      )}
    </div>
  );
}

export default BiaExecutiveDashboardModule;
