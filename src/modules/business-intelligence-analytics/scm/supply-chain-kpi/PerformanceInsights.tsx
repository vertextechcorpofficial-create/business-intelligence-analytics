"use client";

import { AlertCircle, CalendarDays, CheckCircle2, Database, Info, Lightbulb, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SupplyChainSummary } from "./types";
import { buildPerformanceInsights, type InsightSeverity } from "./insights";

const severityStyles: Record<InsightSeverity, { border: string; icon: string; badge: string }> = {
  positive: { border: "border-emerald-500/30", icon: "text-emerald-600 dark:text-emerald-400", badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  informational: { border: "border-blue-500/30", icon: "text-blue-600 dark:text-blue-400", badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  warning: { border: "border-orange-500/30", icon: "text-orange-600 dark:text-orange-400", badge: "bg-orange-500/10 text-orange-700 dark:text-orange-300" },
  critical: { border: "border-red-500/30", icon: "text-red-600 dark:text-red-400", badge: "bg-red-500/10 text-red-700 dark:text-red-300" },
};

const severityLabels: Record<InsightSeverity, string> = { positive: "On track", informational: "For awareness", warning: "Needs attention", critical: "High priority" };

function SeverityIcon({ severity }: { severity: InsightSeverity }) {
  const Icon = severity === "positive" ? CheckCircle2 : severity === "critical" ? ShieldAlert : severity === "warning" ? AlertCircle : Info;
  return <Icon className={`mt-0.5 size-5 shrink-0 ${severityStyles[severity].icon}`} aria-hidden="true" />;
}

export function PerformanceInsights({ summary }: { summary: SupplyChainSummary }) {
  const insights = buildPerformanceInsights(summary);
  const primary = insights.filter(insight => insight.category === "executive" || insight.category === "department" || insight.category === "kpi");
  const sourceItems = insights.slice(0, 6);
  return <Card className="overflow-hidden">
    <CardHeader className="border-b bg-muted/20 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Performance Insights</CardTitle><CardDescription className="mt-1">Automated rule-based analysis for the selected reporting period.</CardDescription></div><Badge variant="outline">Rule-based analysis</Badge></div></CardHeader>
    <CardContent className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <article className="min-w-0 space-y-6 rounded-lg border bg-background p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">SCM Performance Report</p><p className="mt-1 text-sm text-muted-foreground">{summary.from} to {summary.to}</p></div><Badge variant="outline">Evidence-backed</Badge></div><div className="space-y-5">{primary.map(insight => { const style = severityStyles[insight.severity]; return <section key={insight.id} className="flex gap-3"><SeverityIcon severity={insight.severity} /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{insight.title}</h3><Badge className={style.badge}>{severityLabels[insight.severity]}</Badge></div><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{insight.description}</p><p className="mt-2 text-xs text-muted-foreground">{Object.entries(insight.evidence).map(([key, value]) => `${key.replace(/([a-z])([A-Z])/g, "$1 $2")}: ${value ?? "-"}`).join(" · ")}</p></div></section>; })}</div></article>
      <aside className="space-y-4"><Card><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Info className="size-4 text-primary" />Active context</CardTitle><CardDescription>Scope used for this analysis.</CardDescription></CardHeader><CardContent className="space-y-2 text-sm"><div className="flex items-center justify-between rounded-md border px-3 py-2"><span className="text-muted-foreground">Reviewed</span><span className="font-medium">{summary.departmentsIncluded}/{summary.departmentsTotal} departments</span></div><div className="flex items-center justify-between rounded-md border px-3 py-2"><span className="text-muted-foreground">Coverage</span><span className="font-medium">{summary.weightCovered.toFixed(0)}%</span></div><div className="flex items-center gap-2 rounded-md border px-3 py-2 text-xs text-muted-foreground"><CalendarDays className="size-3.5" />{summary.from} to {summary.to}</div></CardContent></Card><Card><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Database className="size-4 text-primary" />Evidence sources</CardTitle><CardDescription>Records used by the rules.</CardDescription></CardHeader><CardContent className="space-y-2">{sourceItems.map(insight => <div key={insight.id} className={`rounded-md border p-3 ${severityStyles[insight.severity].border}`}><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{insight.title}</p><Badge className={severityStyles[insight.severity].badge}>{severityLabels[insight.severity]}</Badge></div><p className="mt-1 text-xs text-muted-foreground">Summary KPI response · selected period</p></div>)}</CardContent></Card></aside>
    </CardContent>
  </Card>;
}
