export type KpiUnit = "PERCENT" | "DAYS" | "PESOS" | "PESOS_PER_CASE" | string;
export type KpiReason = "NOT_BUILT" | "NO_DATA" | "TRACK_ONLY" | "NO_WEIGHT" | string;

export interface SupplyChainKpiCounts {
  [key: string]: number | null | undefined;
}

export interface SupplyChainKpi {
  key: string;
  label: string;
  unit: KpiUnit;
  value: number | null;
  target: number | null;
  direction: "AT_LEAST" | "AT_MOST" | "TRACK_ONLY" | string | null;
  score: number | null;
  meetsTarget: boolean | null;
  weight: number;
  included: boolean;
  reason: KpiReason | null;
  counts: SupplyChainKpiCounts | null;
  drillDown: string | null;
  ruleDays?: number | null;
  ruleDaysMeaning?: string | null;
}

export interface SupplyChainDepartment {
  key: string;
  label: string;
  weight: number;
  score: number | null;
  included: boolean;
  reason: KpiReason | null;
  weightCovered: number;
  kpis: SupplyChainKpi[];
}

export interface SupplyChainSummary {
  from: string;
  to: string;
  overallScore: number | null;
  overallTargetPercent: number;
  meetsTarget: boolean | null;
  weightCovered: number;
  departmentsIncluded: number;
  departmentsTotal: number;
  settingsVersion: number | null;
  settingsEffectiveFrom: string | null;
  departments: SupplyChainDepartment[];
}

export interface SupplyChainDrilldownResponse {
  filters?: Record<string, unknown>;
  rows?: Record<string, unknown>[];
  total?: number;
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

export interface SupplyChainSettings {
  current: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  editable: boolean;
}
