"use client";

import { useEffect, useState } from "react";
import { fetchSupplyChainDrilldown, fetchSupplyChainSummary } from "../api";
import type {
  SupplyChainDrilldownResponse,
  SupplyChainKpi,
  SupplyChainSummary,
} from "../types";

function dateValue(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function useSupplyChainKpi() {
  const today = new Date();
  const [from, setFrom] = useState(`${today.getFullYear()}-01-01`);
  const [to, setTo] = useState(dateValue(today));
  const [revision, setRevision] = useState(0);
  const [summary, setSummary] = useState<SupplyChainSummary>();
  const [loadedKey, setLoadedKey] = useState<string>();
  const [requestError, setRequestError] = useState<{ key: string; message: string }>();
  const [selectedKpi, setSelectedKpi] = useState<SupplyChainKpi>();
  const [drilldown, setDrilldown] = useState<SupplyChainDrilldownResponse>();
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const [drilldownError, setDrilldownError] = useState<string>();

  const requestKey = `${from}:${to}:${revision}`;
  const dateError = from > to ? "The start date must be on or before the end date." : undefined;
  const currentError = requestError?.key === requestKey ? requestError.message : undefined;
  const loading = !dateError && !currentError && loadedKey !== requestKey;

  useEffect(() => {
    if (dateError) return;
    const controller = new AbortController();
    fetchSupplyChainSummary(from, to, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setSummary(data);
        setLoadedKey(requestKey);
      })
      .catch(reason => {
        if (controller.signal.aborted) return;
        setRequestError({
          key: requestKey,
          message: reason instanceof Error ? reason.message : "Unable to load Supply Chain KPIs.",
        });
        setLoadedKey(requestKey);
      });
    return () => controller.abort();
  }, [dateError, from, requestKey, to]);

  async function openDrilldown(kpi: SupplyChainKpi) {
    if (!kpi.drillDown) return;
    setSelectedKpi(kpi);
    setDrilldown(undefined);
    setDrilldownError(undefined);
    setDrilldownLoading(true);
    try {
      setDrilldown(await fetchSupplyChainDrilldown(kpi.drillDown, from, to));
    } catch (reason) {
      setDrilldownError(reason instanceof Error ? reason.message : "Unable to load KPI details.");
    } finally {
      setDrilldownLoading(false);
    }
  }

  return {
    from,
    to,
    setFrom,
    setTo,
    summary,
    loading,
    error: dateError || currentError,
    refresh: () => setRevision(value => value + 1),
    selectedKpi,
    setSelectedKpi,
    openDrilldown,
    drilldown,
    drilldownLoading,
    drilldownError,
  };
}
