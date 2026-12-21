"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Lightbulb } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SupplyChainKpi, SupplyChainSummary } from "./types";
import { buildPerformanceInsights, type InsightSeverity } from "./insights";

const labels: Record<InsightSeverity, string> = { positive: "On track", informational: "For awareness", warning: "Needs attention", critical: "High priority" };

function styleFor(severity: InsightSeverity) {
  if (severity === "critical") return { border: "border-red-500/30 bg-red-500/5", icon: "text-red-600", badge: "border-red-500/30 bg-red-500/10 text-red-700" };
  if (severity === "warning") return { border: "border-orange-500/30 bg-orange-500/5", icon: "text-orange-600", badge: "border-orange-500/30 bg-orange-500/10 text-orange-700" };
  if (severity === "positive") return { border: "border-emerald-500/30 bg-emerald-500/5", icon: "text-emerald-600", badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" };
  return { border: "border-blue-500/30 bg-blue-500/5", icon: "text-blue-600", badge: "border-blue-500/30 bg-blue-500/10 text-blue-700" };
}

function kpiLabel(kpi: SupplyChainKpi) { return kpi.label || kpi.key.replace(/[-_]/g, " "); }

export function DetailedInsights({ summary, onViewKpi }: { summary: SupplyChainSummary; onViewKpi?: (kpi: SupplyChainKpi) => void }) {
  const [departmentKey, setDepartmentKey] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const insights = buildPerformanceInsights(summary).filter(item => ["executive", "department", "kpi"].includes(item.category));
  const departments = departmentKey === "all" ? summary.departments : summary.departments.filter(department => department.key === departmentKey);
  const priorityCards = useMemo(() => departments.flatMap(department => department.kpis.map(kpi => ({ department, kpi, insight: insights.find(item => item.id === `kpi-performance-${department.key}-${kpi.key}`) }))).filter(item => item.insight).slice(0, showAll ? undefined : 6), [departments, insights, showAll]);
  const belowTarget = departments.flatMap(department => department.kpis.filter(kpi => kpi.value !== null && kpi.target !== null && kpi.direction !== "AT_MOST" && kpi.value < kpi.target).map(kpiLabel));

  return <Card className="overflow-hidden"><CardHeader className="border-b bg-muted/20 pb-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><Lightbulb className="size-5 text-primary" />Supply Chain Performance Insights</CardTitle><CardDescription className="mt-1">Management-friendly findings organized by department and prioritized KPI.</CardDescription></div><select aria-label="Filter insights by department" value={departmentKey} onChange={event => { setDepartmentKey(event.target.value); setShowAll(false); }} className="h-9 rounded-md border bg-background px-3 text-sm"><option value="all">All departments</option>{summary.departments.map(department => <option key={department.key} value={department.key}>{department.label}</option>)}</select></div></CardHeader><CardContent className="space-y-4 p-4"><div className="rounded-lg border bg-muted/20 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Department overview</p><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{belowTarget.length ? `${departments.map(department => department.label).join(", ")} performance is primarily challenged by ${belowTarget.slice(0, 3).join(", ")}.` : "No below-target KPI concerns were identified in the selected department and period."}</p></div><div className="grid gap-4 lg:grid-cols-2">{priorityCards.map(({ department, kpi, insight }) => { if (!insight) return null; const style = styleFor(insight.severity); return <article key={`${department.key}-${kpi.key}`} className={`rounded-lg border p-4 ${style.border}`}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{department.label}</p><h3 className="mt-1 text-lg font-semibold">{insight.title}</h3></div><Badge variant="outline" className={style.badge}>{labels[insight.severity]}</Badge></div><p className="mt-3 text-sm leading-relaxed">{insight.description}</p><p className="mt-3 rounded-md bg-background/70 p-3 text-sm"><span className="font-medium">Recommended action:</span> {insight.recommendation || "Review the available KPI records and recorded reasons."}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => onViewKpi?.(kpi)} disabled={!onViewKpi}>View records</Button></article>; })}</div>{insights.filter(item => item.category === "kpi").length > 6 && <Button variant="outline" className="w-full" onClick={() => setShowAll(value => !value)}>{showAll ? "Show priority findings" : `View all ${insights.filter(item => item.category === "kpi").length} KPI insights`}</Button>}{!priorityCards.length && <p className="py-8 text-center text-sm text-muted-foreground"><AlertCircle className="mx-auto mb-2 size-5" />No KPI findings are available for this department and period.</p>}</CardContent></Card>;
}
