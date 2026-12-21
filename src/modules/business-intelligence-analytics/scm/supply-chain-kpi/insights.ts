import type { SupplyChainDepartment, SupplyChainKpi, SupplyChainSummary } from "./types";

export type InsightSeverity = "positive" | "informational" | "warning" | "critical";

export interface PerformanceInsight {
  id: string;
  category: "executive" | "department" | "kpi" | "data_quality";
  severity: InsightSeverity;
  title: string;
  description: string;
  recommendation?: string;
  evidence: Record<string, number | string | null>;
}

function kpiLabel(kpi: SupplyChainKpi) {
  return kpi.label || kpi.key.replace(/[-_]/g, " ");
}

function departmentLabel(department: SupplyChainDepartment) {
  return department.label || department.key.replace(/[-_]/g, " ");
}

function countValue(kpi: SupplyChainKpi, candidates: string[]) {
  if (!kpi.counts) return null;
  const entries = Object.entries(kpi.counts);
  for (const candidate of candidates) {
    const match = entries.find(([key, value]) => key.toLowerCase() === candidate.toLowerCase() && typeof value === "number");
    if (match) return match[1] as number;
  }
  const match = entries.find(([key, value]) => candidates.some(candidate => key.toLowerCase().includes(candidate.toLowerCase())) && typeof value === "number");
  return match ? match[1] as number : null;
}

function kpiCounts(kpi: SupplyChainKpi) {
  const total = countValue(kpi, ["total", "totalRecords", "totalOrders", "totalLines", "totalTrips", "totalVehicles", "totalReports", "records", "orders", "lines", "trips", "vehicles", "reports"]);
  const successful = countValue(kpi, ["onTimeInFull", "fulfilled", "exact", "onTime", "complete", "compliant", "correct", "verified", "available", "resolved", "matched", "cleared"]);
  return total !== null && successful !== null && total >= 0 && successful >= 0 && successful <= total ? { total, successful, missed: total - successful } : null;
}

function investigationAction(kpi: SupplyChainKpi) {
  const key = kpi.key.toLowerCase();
  if (key.includes("otif")) return "Review unsuccessful orders by supplier and recorded delay reason to identify where delivery problems are concentrated.";
  if (key.includes("purchase-order-accuracy") || key.includes("receiving-accuracy")) return "Review quantity shortages and overages by supplier and product to identify recurring discrepancies.";
  if (key.includes("documentation")) return "Review incomplete vehicle documentation and identify which required documents are missing.";
  if (key.includes("report-submission")) return "Review missed deadlines by report type, department, and assigned filer where available.";
  if (key.includes("pm-compliance")) return "Review the maintenance status of vehicles that did not meet the requirement and verify overdue or incomplete records.";
  if (key.includes("loading-verification")) return "Check the remaining trip records and confirm whether the required loading verification was completed.";
  if (key.includes("dispatch")) return "Review missed dispatches by route, vehicle, and recorded delay reason where available.";
  if (key.includes("delivery")) return "Review unsuccessful deliveries by customer and recorded delivery status to identify recurring fulfillment issues.";
  return `Review ${kpiLabel(kpi).toLowerCase()} records by the available supplier, customer, product, vehicle, location, or reason fields.`;
}

function kpiPerformanceInsight(department: SupplyChainDepartment, kpi: SupplyChainKpi): PerformanceInsight | null {
  if (kpi.value === null || kpi.target === null || kpi.reason === "NOT_BUILT") return null;
  const label = kpiLabel(kpi);
  const gap = kpi.direction === "AT_MOST" ? kpi.value - kpi.target : kpi.target - kpi.value;
  const counts = kpiCounts(kpi);
  const below = gap > 0;
  const description = counts
    ? `${counts.successful} of ${counts.total} assessed ${counts.total === 1 ? "record" : "records"} met the ${label.toLowerCase()} requirement (${kpi.value.toFixed(2)}%), ${below ? `falling ${gap.toFixed(2)} percentage points below the ${kpi.target.toFixed(2)}% target` : `meeting or exceeding the ${kpi.target.toFixed(2)}% target`}. ${below ? `${counts.missed} assessed ${counts.missed === 1 ? "record did" : "records did"} not meet the requirement.` : ""}`.trim()
    : `${label} reached ${kpi.value.toFixed(2)}%, ${below ? `falling ${gap.toFixed(2)} percentage points below` : "meeting or exceeding"} its ${kpi.target.toFixed(2)}% target.`;
  const weightText = kpi.weight > 0 ? ` Its KPI weight is ${kpi.weight}, so this result has a meaningful effect on ${departmentLabel(department)} performance.` : "";
  return {
    id: `kpi-performance-${department.key}-${kpi.key}`,
    category: "kpi",
    severity: below && (counts?.missed ?? 0) >= 10 ? "critical" : below ? "warning" : "positive",
    title: below ? `${label} needs attention` : `${label} is on track`,
    description: `${description}${weightText}`,
    recommendation: investigationAction(kpi),
    evidence: { department: departmentLabel(department), actual: kpi.value, target: kpi.target, gap, total: counts?.total ?? null, successful: counts?.successful ?? null, missed: counts?.missed ?? null },
  };
}

export function buildPerformanceInsights(summary: SupplyChainSummary): PerformanceInsight[] {
  const insights: PerformanceInsight[] = [];
  const scoredDepartments = summary.departments.filter(department => department.score !== null);
  const targetGap = summary.overallScore === null ? null : summary.overallTargetPercent - summary.overallScore;

  if (summary.overallScore === null) {
    insights.push({ id: "overall-no-score", category: "executive", severity: "critical", title: "Overall score unavailable", description: "No usable KPI score was returned for the selected reporting period. Management should verify whether the selected period has complete source data before comparing performance.", recommendation: "Confirm the reporting period and investigate KPI sources marked as unavailable.", evidence: { periodFrom: summary.from, periodTo: summary.to } });
  } else if (targetGap !== null && targetGap > 0) {
    insights.push({ id: "overall-below-target", category: "executive", severity: "critical", title: "Overall performance is below target", description: `Supply Chain performance reached ${summary.overallScore.toFixed(2)}%, falling ${targetGap.toFixed(2)} percentage points below the ${summary.overallTargetPercent.toFixed(2)}% target. This indicates that several weighted KPI results require management attention.`, recommendation: "Start with the high-weight KPIs showing the largest verified missed-record volumes.", evidence: { actual: summary.overallScore, target: summary.overallTargetPercent, gap: targetGap } });
  } else {
    insights.push({ id: "overall-target-met", category: "executive", severity: "positive", title: "Overall target achieved", description: `Supply Chain performance reached ${summary.overallScore.toFixed(2)}%, meeting the ${summary.overallTargetPercent.toFixed(2)}% target. The result indicates that the measured KPI set is currently on track.`, recommendation: "Maintain the practices behind the strongest measured KPIs and monitor the next comparable period.", evidence: { actual: summary.overallScore, target: summary.overallTargetPercent, gap: 0 } });
  }

  if (scoredDepartments.length) {
    const highest = [...scoredDepartments].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0];
    const lowest = [...scoredDepartments].sort((a, b) => (a.score ?? 101) - (b.score ?? 101))[0];
    insights.push({ id: "department-leader", category: "department", severity: "positive", title: "Highest-performing department", description: `${departmentLabel(highest)} leads the measured departments with a score of ${highest.score?.toFixed(1)}%.`, evidence: { department: departmentLabel(highest), score: highest.score, coverage: highest.weightCovered } });
    insights.push({ id: "department-lagging", category: "department", severity: "warning", title: "Lowest-performing department", description: `${departmentLabel(lowest)} ranks lowest with a score of ${lowest.score?.toFixed(1)}%.`, evidence: { department: departmentLabel(lowest), score: lowest.score, coverage: lowest.weightCovered } });
  }

  const kpiFindings = summary.departments.flatMap(department => department.kpis.map(kpi => kpiPerformanceInsight(department, kpi)).filter((finding): finding is PerformanceInsight => finding !== null));
  insights.push(...kpiFindings.filter(finding => finding.severity !== "positive").sort((a, b) => Number(b.evidence.missed ?? 0) - Number(a.evidence.missed ?? 0)).slice(0, 6));

  const incompleteDepartments = summary.departments.filter(department => department.weightCovered < 100 || department.reason === "NO_DATA");
  const missingKpis = summary.departments.flatMap(department => department.kpis.filter(kpi => kpi.reason === "NO_DATA" || kpi.reason === "NOT_BUILT"));
  if (incompleteDepartments.length || missingKpis.length) {
    const departmentText = incompleteDepartments.length ? `${incompleteDepartments.map(departmentLabel).join(", ")} have incomplete coverage` : "Some KPI sources are unavailable";
    const kpiText = missingKpis.length ? ` ${missingKpis.length} KPI${missingKpis.length === 1 ? " is" : "s are"} marked as unavailable or without data.` : "";
    insights.push({ id: "data-quality", category: "data_quality", severity: "informational", title: "Data completeness requires attention", description: `${departmentText}.${kpiText}`, evidence: { departmentsWithIncompleteCoverage: incompleteDepartments.length, unavailableKpis: missingKpis.length, weightCovered: summary.weightCovered } });
  }

  return insights;
}
