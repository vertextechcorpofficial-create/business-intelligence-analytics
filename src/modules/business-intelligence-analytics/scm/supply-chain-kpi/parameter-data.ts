export type SourceRow = Record<string, unknown>;

export interface ParameterDataset {
  rows: SourceRow[];
  total: number;
  complete: boolean;
  population: "all" | "misses" | "source";
  notes: string[];
}

export function drilldownParams(path: string, from: string, to: string, outcome: "all" | "misses", page: number, pageSize: number) {
  const params = new URLSearchParams({ from, to, page: String(page), pageSize: String(pageSize) });
  if (path.includes("/warehouse-kpi/") && path.includes("loading-readiness")) {
    params.set("timing", "all");
  } else if (path.includes("/warehouse-kpi/") && path.includes("damage-loss")) {
    if (path.endsWith("/returns")) params.set("reason", "all");
  } else if (!/housekeeping|sop-safety|fleet-utilization|fleet-availability|procurement-lead-time|procurement-cost-savings/.test(path)) {
    params.set("outcome", outcome);
  }
  return params;
}

const collections = ["items", "rows", "purchaseOrders", "orders", "deliveries", "invoices", "vehicles", "plans", "trips", "lines", "receipts", "reports", "transfers", "returns", "counts", "consolidations", "checks", "badOrders", "records", "results", "content", "sections", "weeks", "data"];

export function extractDrilldownRows(value: unknown, depth = 0): SourceRow[] {
  if (depth > 5 || value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.filter((row): row is SourceRow => row !== null && typeof row === "object" && !Array.isArray(row));
  const object = value as SourceRow;
  for (const key of collections) {
    if (Array.isArray(object[key])) return extractDrilldownRows(object[key], depth + 1);
    const nested = extractDrilldownRows(object[key], depth + 1);
    if (nested.length) return nested;
  }
  return [];
}

function responseMeta(response: SourceRow): SourceRow {
  if (response.total !== undefined) return response;
  return response.data && !Array.isArray(response.data) && typeof response.data === "object" ? response.data as SourceRow : response;
}

export async function collectParameterPages(
  loadPage: (page: number, pageSize: number) => Promise<SourceRow>,
  population: ParameterDataset["population"],
  period?: { from: string; to: string },
): Promise<ParameterDataset> {
  const first = await loadPage(1, 100);
  const meta = responseMeta(first);
  const filters = meta.filters as SourceRow | undefined;
  const hasTotal = typeof meta.total === "number" && Number.isInteger(meta.total) && meta.total >= 0;
  const isAudit = Array.isArray(meta.sections);
  const scope = filters?.outcome === "misses" ? "misses" : filters?.outcome === "all" ? "all" : !hasTotal && !isAudit ? "source" : population;
  function validateScope(value: SourceRow) {
    const values = responseMeta(value);
    const returned = values.filters && typeof values.filters === "object" ? values.filters as SourceRow : values;
    if (period && ((typeof returned.from === "string" && returned.from !== period.from) || (typeof returned.to === "string" && returned.to !== period.to))) {
      throw new Error("The parameter source returned a different reporting period. Analysis has been withheld.");
    }
  }
  validateScope(first);
  const rows = extractDrilldownRows(first);
  const total = typeof meta.total === "number" && Number.isInteger(meta.total) && meta.total >= 0 ? meta.total : rows.length;
  const size = typeof meta.pageSize === "number" && Number.isInteger(meta.pageSize) && meta.pageSize > 0 ? meta.pageSize : Math.max(1, rows.length || 100);
  const pageCount = Math.max(1, Math.ceil(total / size));
  // Bound requests, but never present a capped result as a complete population.
  const limit = Math.min(pageCount, 100);
  const signatures = new Set([JSON.stringify(rows)]);
  let repeatedPage = false;
  for (let page = 2; page <= limit; page += 1) {
    const next = await loadPage(page, size);
    validateScope(next);
    const nextMeta = responseMeta(next);
    if ((typeof nextMeta.total === "number" && nextMeta.total !== total) || (typeof nextMeta.page === "number" && nextMeta.page !== page)) {
      throw new Error("The source population or page changed during analysis. Please refresh and retry.");
    }
    const nextRows = extractDrilldownRows(next);
    const signature = JSON.stringify(nextRows);
    if (!nextRows.length || signatures.has(signature)) {
      repeatedPage = true;
      break;
    }
    signatures.add(signature);
    rows.push(...nextRows);
  }
  const complete = (hasTotal || isAudit) && limit === pageCount && !repeatedPage && rows.length === total;
  const notes: string[] = [];
  if (!hasTotal && !isAudit) notes.push("The API did not return a total count; only the supplied records can be compared.");
  if (!complete) notes.push(`Only ${rows.length} of ${total} source records could be loaded. Best/worst performance rankings are withheld.`);
  if (scope === "misses") notes.push("This source contains misses only. Counts show where recorded problems occur, not group success rates.");
  if (scope === "source") notes.push("This source is a selected population (such as loss or discounted lines). Comparisons describe those records only, not overall operational success rates.");
  return { rows, total, complete, population: scope, notes };
}
