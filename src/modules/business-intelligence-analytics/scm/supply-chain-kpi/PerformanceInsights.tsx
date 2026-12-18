"use client";

import { AlertCircle, CheckCircle2, Info, Lightbulb, ShieldAlert } from "lucide-react";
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

function SeverityIcon({ severity }: { severity: InsightSeverity }) {
  const Icon = severity === "positive" ? CheckCircle2 : severity === "critical" ? ShieldAlert : severity === "warning" ? AlertCircle : Info;
  return <Icon className={`mt-0.5 size-5 shrink-0 ${severityStyles[severity].icon}`} aria-hidden="true" />;
}

export function PerformanceInsights({ summary }: { summary: SupplyChainSummary }) {
  const insights = buildPerformanceInsights(summary);
  return <Card className="overflow-hidden"><CardHeader className="border-b bg-muted/20 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Performance Insights</CardTitle><CardDescription className="mt-1">Automated rule-based analysis for {summary.from} to {summary.to}.</CardDescription></div><Badge variant="outline">Deterministic analysis</Badge></div></CardHeader><CardContent className="grid gap-3 p-4 md:grid-cols-2 lg:grid-cols-3">{insights.map(insight => { const style = severityStyles[insight.severity]; return <article key={insight.id} className={`rounded-lg border bg-background p-4 ${style.border}`}><div className="flex items-start gap-3"><SeverityIcon severity={insight.severity} /><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{insight.title}</h3><Badge className={style.badge}>{insight.severity}</Badge></div><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{insight.description}</p><p className="mt-3 text-[11px] text-muted-foreground">Evidence: {Object.entries(insight.evidence).map(([key, value]) => `${key.replace(/([a-z])([A-Z])/g, "$1 $2")}=${value ?? "-"}`).join(" · ")}</p></div></div></article>; })}</CardContent></Card>;
}
