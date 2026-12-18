import { z } from "zod";
import { sessionFetch } from "@/modules/business-intelligence-analytics/warehouse-kpi/api";
import type {
  SupplyChainDrilldownResponse,
  SupplyChainSettings,
  SupplyChainSettingsVersion,
  SupplyChainSummary,
} from "./types";

const kpiSchema = z.object({
  key: z.string(),
  label: z.string(),
  unit: z.string(),
  value: z.number().nullable(),
  target: z.number().nullable(),
  direction: z.string().nullable(),
  score: z.number().nullable(),
  meetsTarget: z.boolean().nullable(),
  weight: z.number(),
  included: z.boolean(),
  reason: z.string().nullable(),
  counts: z.record(z.string(), z.number().nullable()).nullable(),
  drillDown: z.string().nullable(),
  ruleDays: z.number().nullable().optional(),
  ruleDaysMeaning: z.string().nullable().optional(),
});

const summarySchema = z.object({
  from: z.string(),
  to: z.string(),
  overallScore: z.number().nullable(),
  overallTargetPercent: z.number(),
  meetsTarget: z.boolean().nullable(),
  weightCovered: z.number(),
  departmentsIncluded: z.number(),
  departmentsTotal: z.number(),
  settingsVersion: z.number().nullable(),
  settingsEffectiveFrom: z.string().nullable(),
  departments: z.array(z.object({
    key: z.string(),
    label: z.string(),
    weight: z.number(),
    score: z.number().nullable(),
    included: z.boolean(),
    reason: z.string().nullable(),
    weightCovered: z.number(),
    kpis: z.array(kpiSchema),
  })),
});

function errorMessage(data: unknown, status: number) {
  if (data && typeof data === "object") {
    const body = data as Record<string, unknown>;
    if (typeof body.message === "string" && body.message.trim()) return body.message;
    if (Array.isArray(body.errors)) return body.errors.filter(item => typeof item === "string").join(" ");
  }
  if (status === 401) return "Session expired or not authenticated.";
  if (status === 403) return "Access denied.";
  if (status >= 500) return "The Supply Chain KPI service is unavailable. Please retry.";
  return `Request failed (${status}).`;
}

async function requestJson<T>(path: string, options?: RequestInit | AbortSignal): Promise<T> {
  const requestOptions = typeof AbortSignal !== "undefined" && options instanceof AbortSignal
    ? { signal: options }
    : options ?? {};
  const response = await sessionFetch(path, { cache: "no-store", ...requestOptions });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(data, response.status));
  return data as T;
}

export async function fetchSupplyChainSummary(from: string, to: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ from, to });
  const data = await requestJson<unknown>(`/api/bia/supply-chain-kpi/summary?${params}`, signal);
  const parsed = summarySchema.safeParse(data);
  if (!parsed.success) throw new Error("The Supply Chain KPI service returned an invalid summary.");
  return parsed.data as SupplyChainSummary;
}

export async function fetchSupplyChainDrilldown(
  drillDown: string,
  from: string,
  to: string,
  outcome: "misses" | "all" = "misses",
  page = 1,
  pageSize = 25,
  signal?: AbortSignal,
) {
  let path = drillDown.startsWith("/api/")
    ? drillDown
    : `/api/bia/supply-chain-kpi/${drillDown.replace(/^\/+/, "")}`;
  path = path.replace(
    "/supply-chain-kpi/scco/documentation-completeness",
    "/supply-chain-kpi/scco/dispatch-documentation",
  );
  const isWarehouseRoute = path.startsWith("/api/bia/warehouse-kpi/");
  const params = new URLSearchParams({ from, to, page: String(page), pageSize: String(pageSize) });
  if (!isWarehouseRoute) {
    params.set("outcome", outcome);
  }
  return requestJson<SupplyChainDrilldownResponse>(`${path}?${params}`, signal);
}

function extractDrilldownRows(value: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 4 || value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.filter(item => item && typeof item === "object") as Record<string, unknown>[];
  if (typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const keys = ["items", "rows", "data", "purchaseOrders", "orders", "deliveries", "invoices", "vehicles", "plans", "trips", "lines", "records", "results", "content"];
  for (const key of keys) {
    const rows = extractDrilldownRows(record[key], depth + 1);
    if (rows.length) return rows;
  }
  return [];
}

export async function fetchAllSupplyChainDrilldown(drillDown: string, from: string, to: string, signal?: AbortSignal) {
  const first = await fetchSupplyChainDrilldown(drillDown, from, to, "all", 1, 100, signal);
  const rows = extractDrilldownRows(first);
  const total = typeof first.total === "number" ? first.total : rows.length;
  const pageSize = typeof first.pageSize === "number" ? first.pageSize : 100;
  const totalPages = Math.min(100, Math.max(1, Math.ceil(total / pageSize)));
  if (totalPages === 1) return { rows, total };
  const pages = await Promise.all(Array.from({ length: totalPages - 1 }, (_, index) => fetchSupplyChainDrilldown(drillDown, from, to, "all", index + 2, pageSize, signal)));
  return { rows: rows.concat(...pages.map(extractDrilldownRows)), total };
}

export async function fetchSupplyChainSettings(signal?: AbortSignal) {
  const data = await requestJson<unknown>("/api/bia/supply-chain-kpi/settings", signal);
  return data as SupplyChainSettings;
}

export async function fetchSupplyChainSettingsHistory(signal?: AbortSignal) {
  const data = await requestJson<unknown>("/api/bia/supply-chain-kpi/settings/history", signal);
  return data as SupplyChainSettingsVersion[];
}

export async function saveSupplyChainSettings(payload: unknown, signal?: AbortSignal) {
  return requestJson<SupplyChainSettingsVersion>("/api/bia/supply-chain-kpi/settings", {
    method: "POST",
    signal,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function cancelSupplyChainSettings(id: number, signal?: AbortSignal) {
  const response = await sessionFetch(`/api/bia/supply-chain-kpi/settings/${id}`, {
    method: "DELETE",
    signal,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(data, response.status));
}
