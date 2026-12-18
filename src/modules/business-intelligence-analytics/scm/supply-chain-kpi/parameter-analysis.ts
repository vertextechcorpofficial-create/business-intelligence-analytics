import type { SupplyChainKpi } from "./types";
import type { ParameterDataset, SourceRow } from "./parameter-data";

interface DimensionDefinition { label: string; names: string[]; ids?: string[] }
interface Measurement { earned: number; possible: number; unit: string; method: "ratio" | "mean" | "sum"; lower: boolean }
export interface ParameterGroup {
  key: string;
  label: string;
  records: number;
  value: number;
  earned: number;
  possible: number;
  missed: number | null;
  failureShare: number | null;
}
export interface ParameterDimension {
  label: string;
  groups: ParameterGroup[];
  best: ParameterGroup | null;
  worst: ParameterGroup | null;
  unit: string;
  method: Measurement["method"];
  lower: boolean;
  excluded: number;
  ties: boolean;
}
export interface ParameterAnalysis {
  dimensions: ParameterDimension[];
  notes: string[];
  records: number;
  population: ParameterDataset["population"];
  complete: boolean;
  measure: string;
}

const dimension = (label: string, names: string[], ids?: string[]): DimensionDefinition => ({ label, names, ids });
const supplier = dimension("Supplier", ["supplierName", "supplier"], ["supplierId"]);
const customer = dimension("Customer", ["customerName", "customer"], ["customerCode", "customerId"]);
const branch = dimension("Warehouse", ["branchName", "warehouseName", "branch"], ["branchId", "warehouseId"]);
const product = dimension("Product", ["productName", "productDescription", "materialName"], ["productCode", "productId", "materialId"]);
const vehicle = dimension("Vehicle", ["vehiclePlate", "plate", "vehicleName", "vehicle", "name"], ["vehicleId"]);
const driver = dimension("Assigned driver", ["driverName", "driver"], ["driverId"]);
const route = dimension("Route", ["routeName", "route"], ["routeId"]);
const reason = dimension("Recorded reason", ["failureReason", "delayReason", "reason", "mistake"]);
const status = dimension("Status", ["status", "orderStatus"]);
const plannedDate = dimension("Planned date", ["plannedDate"]);
const type = dimension("Document type", ["documentType", "type", "reportType"]);
const section = dimension("Audit section", ["section", "sectionName"]);
const fromBranch = dimension("Source warehouse", ["sourceBranchName", "fromBranch", "fromBranchName"], ["sourceBranchId", "fromBranchId"]);
const toBranch = dimension("Destination warehouse", ["targetBranchName", "toBranch", "toBranchName"], ["targetBranchId", "toBranchId"]);

// Dimensions and measurements are explicit per KPI; a document creator is never
// assumed to be its responsible person, nor is an arbitrary numeric field a result.
const definitions: Record<string, { dimensions: DimensionDefinition[]; measure: string }> = {
  "supplier-otif": { dimensions: [supplier, reason], measure: "Orders received on time and in full" },
  "material-availability": { dimensions: [product, branch, supplier, customer], measure: "Lines with sufficient material" },
  "material-availability-vs-plan": { dimensions: [product, branch, supplier, customer], measure: "Lines with sufficient material" },
  "purchase-order-accuracy": { dimensions: [supplier, product, reason], measure: "Exactly received order lines" },
  "procurement-lead-time": { dimensions: [supplier, product], measure: "Average days to first receipt (lower is faster; tracking only)" },
  "emergency-purchase-rate": { dimensions: [supplier, product, branch], measure: "Emergency purchases as a share of purchases (lower is better)" },
  "procurement-cost-savings": { dimensions: [supplier, product], measure: "Recorded cost savings (tracking only)" },
  "partner-milestone-attainment": { dimensions: [supplier, dimension("Partner", ["partnerName"], ["partnerId"])], measure: "Recorded milestone completion" },
  "on-time-dispatch": { dimensions: [driver, vehicle, branch, route, reason], measure: "Trips departing on time" },
  "on-time-delivery": { dimensions: [customer, route, driver, branch, reason], measure: "Orders delivered on time" },
  "delivery-fulfillment": { dimensions: [customer, route, status, reason], measure: "Fulfilled deliveries" },
  "fleet-utilization": { dimensions: [vehicle, branch], measure: "Used vehicle-days / possible vehicle-days" },
  "fleet-availability": { dimensions: [vehicle, branch], measure: "Available time / possible time" },
  "pm-compliance": { dimensions: [vehicle, branch], measure: "Vehicles marked compliant with maintenance" },
  "fuel-cost-per-case": { dimensions: [vehicle, route], measure: "Recorded fuel cost per case (lower is better; tracking only)" },
  "receiving-accuracy": { dimensions: [supplier, branch, product], measure: "Exactly received SKU lines / SKU lines" },
  "inventory-location-compliance": { dimensions: [branch, product, dimension("Location", ["locationName", "location"], ["locationId"])], measure: "Compliant inventory locations" },
  "stocking-level-accuracy": { dimensions: [branch, customer, product], measure: "Fully allocated SKU lines / SKU lines" },
  "inventory-accuracy": { dimensions: [branch, product], measure: "Exact SKU lines / counted SKU lines" },
  "housekeeping": { dimensions: [section, branch], measure: "Audit points earned / points possible" },
  "sop-safety": { dimensions: [section, branch], measure: "Audit points earned / points possible" },
  "order-picking-accuracy": { dimensions: [branch, { label: "Assigned pickers", names: ["pickers", "pickerName", "picker"] }, product], measure: "Exact SKU lines / picked SKU lines" },
  "on-time-loading-readiness": { dimensions: [branch, dimension("Timing result", ["timing"])], measure: "Consolidations marked ready on time" },
  "stock-damage-loss": { dimensions: [fromBranch, toBranch, product, reason], measure: "Recorded loss amount by group; not a loss-rate calculation" },
  "system-transaction-accuracy": { dimensions: [customer, branch, reason], measure: "Invoices marked correct" },
  "posting-timeliness": { dimensions: [branch, type, reason], measure: "Documents posted on time" },
  "documentation-completeness": { dimensions: [product, supplier, branch, type, dimension("Missing documentation", ["missing"])], measure: "Receipts marked complete" },
  "report-submission": { dimensions: [dimension("Report", ["title", "taskTitle"], ["taskId"]), type, dimension("Department", ["departmentName"], ["departmentId"]), branch, dimension("Assigned filer", ["filerName", "assignedFiler"], ["filerId"])], measure: "Reports submitted on time" },
  "transaction-reconciliation": { dimensions: [fromBranch, toBranch, product], measure: "Transfers with matching allocated and received quantities" },
  "exception-resolution": { dimensions: [customer, reason, type], measure: "Exceptions marked resolved" },
  "dispatch-documentation": { dimensions: [customer, branch, type], measure: "Invoices with received documentation" },
  "loading-verification": { dimensions: [vehicle, branch], measure: "Trips marked verified" },
  "dispatch-coordination": { dimensions: [plannedDate, status, branch], measure: "Plans dispatched on time" },
  "post-dispatch-reconciliation": { dimensions: [customer, branch, status], measure: "Deliveries marked cleared" },
  "rtv-rud-recording": { dimensions: [customer, branch], measure: "Returned deliveries with a recorded return" },
  "fleet-documentation": { dimensions: [vehicle, dimension("Document type", ["documentType", "missingDocumentType"])], measure: "Vehicles with complete documentation" },
};

const aliases: Record<string, string> = {
  "housekeeping-5s": "housekeeping", "housekeeping-5-s": "housekeeping", "sop-safety-compliance": "sop-safety",
  "picking-accuracy": "order-picking-accuracy", "stocking-level": "stocking-level-accuracy",
  "loading-readiness": "on-time-loading-readiness", "stock-damage-and-loss": "stock-damage-loss",
  "stock-damage": "stock-damage-loss", "fuel-per-case": "fuel-cost-per-case", "fuel-cost": "fuel-cost-per-case",
  "location-compliance": "inventory-location-compliance", "damage-loss": "stock-damage-loss",
  "on-time-loading": "on-time-loading-readiness",
};

function normalize(value: string) { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }
export function readField(row: SourceRow, names: string[]): unknown {
  for (const name of names) {
    const key = Object.keys(row).find(key => normalize(key) === normalize(name));
    if (key && row[key] !== null && row[key] !== undefined && row[key] !== "") return row[key];
  }
  return undefined;
}
function number(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}
function boolean(value: unknown): boolean | null {
  if (value === true || value === 1 || (typeof value === "string" && /^(true|yes|1)$/i.test(value.trim()))) return true;
  if (value === false || value === 0 || (typeof value === "string" && /^(false|no|0)$/i.test(value.trim()))) return false;
  return null;
}
function ratio(row: SourceRow, earnedNames: string[], possibleNames: string[]): Measurement | null {
  const earned = number(readField(row, earnedNames));
  const possible = number(readField(row, possibleNames));
  if (earned === null || possible === null || possible <= 0 || earned < 0 || earned > possible) return null;
  return { earned, possible, unit: "PERCENT", method: "ratio", lower: false };
}
function binary(value: boolean | null): Measurement | null {
  return value === null ? null : { earned: value ? 1 : 0, possible: 1, unit: "PERCENT", method: "ratio", lower: false };
}

function measureRow(key: string, row: SourceRow, kpi: SupplyChainKpi): Measurement | null {
  if (["housekeeping", "sop-safety"].includes(key)) return ratio(row, ["pointsEarned"], ["pointsPossible"]);
  if (["receiving-accuracy", "inventory-accuracy", "order-picking-accuracy"].includes(key)) return ratio(row, ["exactSkuLines"], ["skuLines"]);
  if (key === "stocking-level-accuracy") return ratio(row, ["fullyAllocatedSkuLines"], ["skuLines"]);
  if (key === "fleet-utilization") return ratio(row, ["daysUsed", "vehicleDays"], ["possibleDays", "possibleVehicleDays"]);
  if (key === "fleet-availability") {
    const direct = ratio(row, ["availableMinutes"], ["possibleMinutes"]);
    if (direct) return direct;
    const possible = number(readField(row, ["possibleMinutes"]));
    const down = number(readField(row, ["downMinutes"]));
    return possible !== null && possible > 0 && down !== null && down >= 0 && down <= possible ? { earned: possible - down, possible, unit: "PERCENT", method: "ratio", lower: false } : null;
  }
  if (key === "procurement-lead-time") {
    const days = number(readField(row, ["days", "leadTimeDays"]));
    return days === null || days < 0 ? null : { earned: days, possible: 1, unit: "DAYS", method: "mean", lower: true };
  }
  if (key === "stock-damage-loss" || key === "procurement-cost-savings") {
    const amount = number(readField(row, key === "stock-damage-loss" ? ["lossAmount", "damageAmount", "amount"] : ["saving", "savingsAmount", "costSavings"]));
    return amount === null || amount < 0 ? null : { earned: amount, possible: 1, unit: "PESOS", method: "sum", lower: key === "stock-damage-loss" };
  }
  if (key === "fuel-cost-per-case") {
    const cost = number(readField(row, ["fuelCost", "totalFuelCost"]));
    const cases = number(readField(row, ["cases", "casesHandled"]));
    if (cost !== null && cost >= 0 && cases !== null && cases > 0) return { earned: cost, possible: cases, unit: "PESOS_PER_CASE", method: "ratio", lower: true };
    const rate = number(readField(row, ["costPerCase", "fuelCostPerCase"]));
    return rate === null || rate < 0 ? null : { earned: rate, possible: 1, unit: "PESOS_PER_CASE", method: "mean", lower: true };
  }

  const booleanFields: Record<string, string[]> = {
    "supplier-otif": ["onTimeInFull"], "material-availability": ["available", "inStock"], "material-availability-vs-plan": ["available", "inStock"],
    "purchase-order-accuracy": ["exact"], "on-time-dispatch": ["onTime"], "on-time-delivery": ["onTime"],
    "delivery-fulfillment": ["fulfilled"], "pm-compliance": ["compliant"], "system-transaction-accuracy": ["correct"],
    "posting-timeliness": ["onTime"], "documentation-completeness": ["complete"], "report-submission": ["onTime"],
    "transaction-reconciliation": ["matched"], "exception-resolution": ["resolved"], "dispatch-documentation": ["received"],
    "loading-verification": ["verified"], "dispatch-coordination": ["onTime"], "post-dispatch-reconciliation": ["cleared"],
    "rtv-rud-recording": ["recorded"], "fleet-documentation": ["complete"], "inventory-location-compliance": ["compliant"],
    "partner-milestone-attainment": ["attained", "completed"], "emergency-purchase-rate": ["emergency", "isEmergency"],
  };
  const outcome = boolean(readField(row, booleanFields[key] || []));
  if (outcome !== null) {
    const result = binary(outcome)!;
    return key === "emergency-purchase-rate" ? { ...result, lower: true } : result;
  }
  if (key === "transaction-reconciliation") {
    const allocated = number(readField(row, ["allocated"]));
    const received = number(readField(row, ["received"]));
    return allocated !== null && received !== null ? binary(allocated === received) : null;
  }
  if (key === "purchase-order-accuracy") {
    const difference = number(readField(row, ["difference"]));
    return difference === null ? null : binary(difference === 0);
  }
  if (["material-availability", "material-availability-vs-plan"].includes(key)) {
    const available = number(readField(row, ["availableQty", "availableQuantity"]));
    const required = number(readField(row, ["requiredQty", "requiredQuantity"]));
    return available !== null && required !== null && required > 0 ? binary(available >= required) : null;
  }
  if (key === "on-time-loading-readiness") {
    const timing = readField(row, ["timing"]);
    if (typeof timing === "string" && /^(excellent|on[ _-]?time|on[ _-]?schedule|late)$/i.test(timing.trim())) return binary(!/^late$/i.test(timing.trim()));
    return binary(boolean(readField(row, ["onTime"])));
  }
  // Null daysLate is not zero: never received / never dispatched must not pass.
  if (["on-time-dispatch", "dispatch-coordination"].includes(key)) {
    const daysLate = number(readField(row, ["daysLate"]));
    return daysLate === null ? null : binary(daysLate <= (kpi.ruleDays ?? 0));
  }
  return null;
}

function dimensionValue(row: SourceRow, definition: DimensionDefinition): { key: string; label: string } | null {
  const raw = readField(row, definition.names);
  const id = readField(row, definition.ids || []);
  if (raw === undefined && id === undefined) return null;
  if (raw !== undefined && typeof raw !== "string" && typeof raw !== "number" && !Array.isArray(raw)) return null;
  const label = raw === undefined ? `${definition.label} #${String(id)}` : Array.isArray(raw) ? raw.filter(value => typeof value === "string").join(", ") : String(raw).trim();
  if (!label || label === "--") return null;
  // An assigned picker list is treated as a team, never duplicated per person.
  return { key: id === undefined ? `name:${label.toLowerCase()}` : `id:${String(id)}`, label };
}

export function analyzeKpiParameters(kpi: SupplyChainKpi, dataset: ParameterDataset): ParameterAnalysis {
  const slug = kpi.key.toLowerCase().replace(/[_\s/&]+/g, "-").replace(/-+/g, "-");
  const key = aliases[slug] || slug;
  const definition = definitions[key];
  const notes = [...dataset.notes];
  const result: ParameterAnalysis = { dimensions: [], notes, records: dataset.rows.length, complete: dataset.complete, population: dataset.population, measure: definition?.measure || kpi.label };
  if (kpi.reason === "NOT_BUILT" || kpi.reason === "NO_DATA") {
    notes.push(kpi.reason === "NOT_BUILT" ? "The backend has not built a measured source for this KPI yet." : "The backend reports no eligible KPI measurements for this period.");
    return result;
  }
  if (!definition) {
    notes.push("This KPI has no verified record-level calculation mapping yet. Its official score is still provided by the backend.");
    return result;
  }
  const measuredRows = dataset.rows.map(row => {
    const measurement = measureRow(key, row, kpi);
    return { row, measurement: measurement?.unit === "PERCENT" && kpi.direction === "AT_MOST" ? { ...measurement, lower: true } : measurement };
  }).filter((item): item is { row: SourceRow; measurement: Measurement } => item.measurement !== null);
  const omitted = dataset.rows.length - measuredRows.length;
  if (omitted) notes.push(`${omitted} records were excluded because a required measurement was missing, invalid, or ungraded. Missing values are not treated as zero.`);
  if (!measuredRows.length) {
    notes.push("The source did not return the measurement fields needed for a trustworthy parameter comparison.");
    return result;
  }
  const unweightedFuel = key === "fuel-cost-per-case" && measuredRows.some(item => item.measurement.method === "mean");
  if (unweightedFuel) {
    notes.push("Fuel cost/case values are unweighted record averages because cost and case denominators are missing. Best/worst rankings are withheld.");
    // Use a single descriptive grain if only part of the source has denominators.
    for (const item of measuredRows) {
      if (item.measurement.method === "ratio") item.measurement = { ...item.measurement, earned: item.measurement.earned / item.measurement.possible, possible: 1, method: "mean" };
    }
  }
  for (const dimension of definition.dimensions) {
    const groups = new Map<string, { label: string; records: number; earned: number; possible: number }>();
    const measurement = measuredRows[0].measurement;
    let excluded = 0;
    for (const { row, measurement } of measuredRows) {
      const value = dimensionValue(row, dimension);
      if (!value) { excluded += 1; continue; }
      const group = groups.get(value.key) || { label: value.label, records: 0, earned: 0, possible: 0 };
      // Prefer a name encountered later over an ID-only fallback.
      if (group.label.startsWith(`${dimension.label} #`) && !value.label.startsWith(`${dimension.label} #`)) group.label = value.label;
      group.records += 1;
      group.earned += measurement.earned;
      group.possible += measurement.possible;
      groups.set(value.key, group);
    }
    const grouped: ParameterGroup[] = [...groups.entries()].map(([groupKey, group]) => ({
      ...group, key: groupKey,
      value: measurement.method === "ratio" ? group.earned / group.possible * (measurement.unit === "PERCENT" ? 100 : 1) : measurement.method === "mean" ? group.earned / group.records : group.earned,
      missed: measurement.method === "ratio" && measurement.unit === "PERCENT" ? (measurement.lower ? group.earned : group.possible - group.earned) : null,
      failureShare: null,
    }));
    if (!grouped.length) continue;
    const totalMissed = grouped.reduce((sum, group) => sum + (group.missed ?? 0), 0);
    grouped.forEach(group => { group.failureShare = totalMissed > 0 && group.missed !== null ? group.missed / totalMissed * 100 : null; });
    grouped.sort((a, b) => (measurement.lower ? a.value - b.value : b.value - a.value) || b.records - a.records || a.label.localeCompare(b.label));
    const enough = grouped.filter(group => group.records >= 2 || ["Vehicle", "Audit section"].includes(dimension.label));
    const rankable = dataset.complete && dataset.population !== "misses" && !unweightedFuel && enough.length > 1;
    const ties = rankable && Math.abs(enough[0].value - enough[enough.length - 1].value) < 0.005;
    result.dimensions.push({ label: dimension.label, groups: grouped, best: rankable && !ties ? enough[0] : null, worst: rankable && !ties ? enough[enough.length - 1] : null, ties, unit: measurement.unit, method: measurement.method, lower: measurement.lower, excluded });
  }
  if (!result.dimensions.length) notes.push("No supplier, warehouse, product, assignment, or other supported grouping was returned with these measurements.");
  if (key === "stock-damage-loss") notes.push("Loss amounts do not include a purchase-value denominator. Higher loss value identifies concentration, not a worse warehouse loss rate.");
  if (key === "procurement-cost-savings") notes.push("Savings totals describe discounted lines only and depend on purchased volume; they are not supplier efficiency rates.");
  if (result.dimensions.some(item => item.label === "Assigned driver" || item.label === "Assigned pickers")) notes.push("Assignments show association only. They do not establish that a person caused the result; picker lists are evaluated as assigned teams.");
  return result;
}

export interface ParameterNarratives {
  performance: string;
  findings: string[];
  action: string;
}

function narrativeValue(value: number | null, unit: string) {
  if (value === null) return "unavailable";
  if (unit === "PERCENT") return `${value.toFixed(2)}%`;
  if (unit === "DAYS") return `${value.toFixed(1)} days`;
  if (unit === "PESOS" || unit === "PESOS_PER_CASE") return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 2 }).format(value);
  return value.toFixed(2);
}

export function generateParameterNarratives(kpi: SupplyChainKpi, analysis: ParameterAnalysis): ParameterNarratives {
  const actual = kpi.value;
  const target = kpi.target;
  let performance = `${kpi.label} could not be evaluated for this period because the source returned no usable measurement.`;
  if (actual !== null && target !== null) {
    const unit = kpi.unit || "PERCENT";
    if (kpi.direction === "AT_MOST") {
      const gap = actual - target;
      performance = gap > 0
        ? `${kpi.label} reached ${narrativeValue(actual, unit)}, exceeding its lower-is-better target of ${narrativeValue(target, unit)} by ${narrativeValue(gap, unit)}.`
        : `${kpi.label} reached ${narrativeValue(actual, unit)}, within its lower-is-better target of ${narrativeValue(target, unit)}.`;
    } else {
      const gap = target - actual;
      performance = gap > 0
        ? `${kpi.label} reached ${narrativeValue(actual, unit)}, falling ${narrativeValue(gap, unit)} below its ${narrativeValue(target, unit)} target.`
        : `${kpi.label} reached ${narrativeValue(actual, unit)}, meeting or exceeding its ${narrativeValue(target, unit)} target.`;
    }
  }
  const findings = analysis.dimensions.flatMap(dimension => {
    const messages: string[] = [];
    if (dimension.best) messages.push(`${dimension.best.label} recorded the ${dimension.lower ? "lowest" : "highest"} ${dimension.label.toLowerCase()} result at ${narrativeValue(dimension.best.value, dimension.unit)} across ${dimension.best.records} records${dimension.best.records < 5 ? "; the small sample limits comparison reliability" : ""}.`);
    if (dimension.worst && dimension.worst.key !== dimension.best?.key) messages.push(`${dimension.worst.label} needs the most attention, with ${narrativeValue(dimension.worst.value, dimension.unit)} across ${dimension.worst.records} records${dimension.worst.records < 5 ? "; the small sample limits comparison reliability" : ""}.`);
    return messages;
  }).slice(0, 5);
  const worst = analysis.dimensions.find(dimension => dimension.worst)?.worst;
  const action = worst
    ? `Review ${worst.label}'s ${kpi.label.toLowerCase()} records, including dates, statuses, and recorded reasons where available.`
    : analysis.notes[0] || `Review the ${kpi.label.toLowerCase()} source records and confirm that the required measurement fields are available.`;
  return { performance, findings, action };
}
