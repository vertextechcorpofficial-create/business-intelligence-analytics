import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/auth-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIST_ROUTES = new Set([
  "logistics/on-time-dispatch/trips",
  "logistics/on-time-delivery/orders",
  "logistics/delivery-fulfillment/deliveries",
  "logistics/fleet-utilization/vehicles",
  "logistics/fleet-availability/vehicles",
  "logistics/pm-compliance/vehicles",
  "procurement/supplier-otif/purchase-orders",
  "procurement/purchase-order-accuracy/lines",
  "procurement/procurement-lead-time/purchase-orders",
  "procurement/material-availability/lines",
  "procurement/procurement-cost-savings/lines",
  "scco/post-dispatch-reconciliation/deliveries",
  "scco/rtv-rud-recording/deliveries",
  "scco/dispatch-documentation/invoices",
  "scco/dispatch-coordination/plans",
  "scco/fleet-documentation/vehicles",
  "scco/loading-verification/trips",
  "sca/report-submission/reports",
]);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value: string | null): value is string {
  if (!value || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return jsonError("Authentication required.", 401);

  const { path } = await context.params;
  if (!path.length || path.some(segment => !/^[a-zA-Z0-9-]+$/.test(segment))) {
    return jsonError("Invalid Supply Chain KPI route.", 400);
  }

  const route = path.join("/");
  const isSummary = route === "summary";
  const isSettings = path[0] === "settings";
  const isSettingsHistory = route === "settings/history";
  const isSettingsItem = isSettings && path.length === 2 && /^[1-9]\d*$/.test(path[1]);
  const isList = LIST_ROUTES.has(route);

  if (isSettings && !isSettingsHistory && !isSettingsItem && path.length > 1) {
    return jsonError("Unknown Supply Chain KPI settings endpoint.", 404);
  }
  if (!isSummary && !isList && !isSettings && !isSettingsHistory && !isSettingsItem) {
    return jsonError("Unknown Supply Chain KPI endpoint.", 404);
  }

  const methodAllowed = isSettingsItem
    ? request.method === "DELETE"
    : isSettings && !isSettingsHistory
      ? ["GET", "POST"].includes(request.method)
      : request.method === "GET";
  if (!methodAllowed) return jsonError("Method not allowed.", 405);

  const base = process.env.SPRING_API_BASE_URL;
  if (!base) return jsonError("Spring backend is not configured.", 503);

  const upstream = new URL(`${base.replace(/\/+$/, "")}/api/bia/supply-chain-kpi/${route}`);
  upstream.search = request.nextUrl.search;

  if (isSettings || isSettingsHistory || isSettingsItem) {
    if (upstream.search) return jsonError("Settings routes do not accept query parameters.", 400);
  } else {
    const from = upstream.searchParams.get("from");
    const to = upstream.searchParams.get("to");
    if (upstream.searchParams.getAll("from").length !== 1 || upstream.searchParams.getAll("to").length !== 1) {
      return jsonError("Provide exactly one from and to date.", 400);
    }
    if (!isValidDate(from) || !isValidDate(to)) {
      return jsonError("from and to must be real dates in YYYY-MM-DD format.", 400);
    }
    if (from > to) return jsonError("from must be on or before to.", 400);
  }

  try {
    const body = ["POST", "PUT", "PATCH"].includes(request.method)
      ? await request.text()
      : undefined;
    const response = await fetch(upstream, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      ...(body !== undefined ? { body } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    });

    return new NextResponse(response.status === 204 ? null : await response.text(), {
      status: response.status,
      headers: {
        "Content-Type": response.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return jsonError("Supply Chain KPI service is unavailable or timed out. Please retry.", 502);
  }
}

export { proxy as GET };
export { proxy as POST };
export { proxy as DELETE };
