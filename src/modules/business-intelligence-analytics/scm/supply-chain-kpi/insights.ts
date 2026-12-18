import type { SupplyChainDepartment, SupplyChainKpi, SupplyChainSummary } from "./types";

export type InsightSeverity = "positive" | "informational" | "warning" | "critical";

export interface PerformanceInsight {
  id: string;
  category: "executive" | "department" | "kpi" | "data_quality";
  severity: InsightSeverity;
  title: string;
  description: string;
  evidence: Record<string, number | string | null>;
}

function attainment(kpi: SupplyChainKpi) {
  if (kpi.value !== null && kpi.target !== null && kpi.target > 0 && kpi.direction !== "TRACK_ONLY") {
    return kpi.direction === "AT_MOST"
      ? (kpi.value === 0 ? 100 : (kpi.target / kpi.value) * 100)
      : (kpi.value / kpi.target) * 100;
  }
  return kpi.score;
}

function kpiLabel(kpi: SupplyChainKpi) {
  return kpi.label || kpi.key.replace(/[-_]/g, " ");
}

function departmentLabel(department: SupplyChainDepartment) {
  return department.label || department.key.replace(/[-_]/g, " ");
}

export function buildPerformanceInsights(summary: SupplyChainSummary): PerformanceInsight[] {
  const insights: PerformanceInsight[] = [];
  const scoredDepartments = summary.departments.filter(department => department.score !== null);
  const scoredKpis = summary.departments.flatMap(department => department.kpis.filter(kpi => attainment(kpi) !== null));
  const targetGap = summary.overallScore === null ? null : summary.overallTargetPercent - summary.overallScore;

  if (summary.overallScore === null) {
    insights.push({ id: "overall-no-score", category: "executive", severity: "critical", title: "Overall score unavailable", description: "No usable KPI score was returned for the selected reporting period.", evidence: { periodFrom: summary.from, periodTo: summary.to } });
  } else if (targetGap !== null && targetGap > 0) {
    insights.push({ id: "overall-below-target", category: "executive", severity: "critical", title: "Overall performance is below target", description: `Supply Chain performance is ${summary.overallScore.toFixed(2)}%, ${targetGap.toFixed(2)} percentage points below the ${summary.overallTargetPercent.toFixed(2)}% target.`, evidence: { actual: summary.overallScore, target: summary.overallTargetPercent, gap: targetGap } });
  } else {
    insights.push({ id: "overall-target-met", category: "executive", severity: "positive", title: "Overall target achieved", description: `Supply Chain performance is ${summary.overallScore.toFixed(2)}%, meeting the ${summary.overallTargetPercent.toFixed(2)}% target.`, evidence: { actual: summary.overallScore, target: summary.overallTargetPercent, gap: 0 } });
  }

  if (scoredDepartments.length) {
    const highest = [...scoredDepartments].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0];
    const lowest = [...scoredDepartments].sort((a, b) => (a.score ?? 101) - (b.score ?? 101))[0];
    insights.push({ id: "department-leader", category: "department", severity: "positive", title: "Highest-performing department", description: `${departmentLabel(highest)} leads the measured departments with a score of ${highest.score?.toFixed(1)}%.`, evidence: { department: departmentLabel(highest), score: highest.score, coverage: highest.weightCovered } });
    insights.push({ id: "department-lagging", category: "department", severity: "warning", title: "Lowest-performing department", description: `${departmentLabel(lowest)} ranks lowest with a score of ${lowest.score?.toFixed(1)}%.`, evidence: { department: departmentLabel(lowest), score: lowest.score, coverage: lowest.weightCovered } });
  }

  if (scoredKpis.length) {
    const strongest = [...scoredKpis].sort((a, b) => (attainment(b) ?? -1) - (attainment(a) ?? -1))[0];
    const weakest = [...scoredKpis].sort((a, b) => (attainment(a) ?? 101) - (attainment(b) ?? 101))[0];
    insights.push({ id: "kpi-strongest", category: "kpi", severity: "positive", title: "Strongest individual KPI", description: `${kpiLabel(strongest)} has the highest target attainment at ${(attainment(strongest) ?? 0).toFixed(1)}%.`, evidence: { kpi: kpiLabel(strongest), actual: strongest.value, target: strongest.target, attainment: attainment(strongest) } });
    insights.push({ id: "kpi-weakest", category: "kpi", severity: "critical", title: "Largest KPI performance gap", description: `${kpiLabel(weakest)} has the lowest target attainment at ${(attainment(weakest) ?? 0).toFixed(1)}%.`, evidence: { kpi: kpiLabel(weakest), actual: weakest.value, target: weakest.target, attainment: attainment(weakest) } });
  }

  const incompleteDepartments = summary.departments.filter(department => department.weightCovered < 100 || department.reason === "NO_DATA");
  const missingKpis = summary.departments.flatMap(department => department.kpis.filter(kpi => kpi.reason === "NO_DATA" || kpi.reason === "NOT_BUILT"));
  if (incompleteDepartments.length || missingKpis.length) {
    const departmentText = incompleteDepartments.length ? `${incompleteDepartments.map(departmentLabel).join(", ")} have incomplete coverage` : "Some KPI sources are unavailable";
    const kpiText = missingKpis.length ? ` ${missingKpis.length} KPI${missingKpis.length === 1 ? " is" : "s are"} marked as unavailable or without data.` : "";
    insights.push({ id: "data-quality", category: "data_quality", severity: "informational", title: "Data completeness requires attention", description: `${departmentText}.${kpiText}`, evidence: { departmentsWithIncompleteCoverage: incompleteDepartments.length, unavailableKpis: missingKpis.length, weightCovered: summary.weightCovered } });
  }

  return insights;
}
