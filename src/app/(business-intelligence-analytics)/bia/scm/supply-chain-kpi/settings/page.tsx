import SupplyChainKpiSettingsPage from "@/modules/business-intelligence-analytics/scm/supply-chain-kpi/SupplyChainKpiSettingsPage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default function Page() {
  return <div className="h-full min-h-0 overflow-y-auto"><SupplyChainKpiSettingsPage /></div>;
}
