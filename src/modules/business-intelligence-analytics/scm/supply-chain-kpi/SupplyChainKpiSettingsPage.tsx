"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  CalendarClock,
  Check,
  ClipboardCheck,
  History,
  LoaderCircle,
  RefreshCw,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Target,
  Truck,
  UserCog,
  Warehouse,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  cancelSupplyChainSettings,
  fetchSupplyChainSettings,
  fetchSupplyChainSettingsHistory,
  saveSupplyChainSettings,
} from "./api";
import type {
  SupplyChainSettings,
  SupplyChainSettingsDepartment,
  SupplyChainSettingsKpi,
  SupplyChainSettingsVersion,
} from "./types";

const dayRules: Record<string, { min: number; max: number }> = {
  "supplier-otif": { min: 1, max: 60 },
  "on-time-dispatch": { min: 0, max: 30 },
  "pm-compliance": { min: 1, max: 730 },
  "posting-timeliness": { min: 0, max: 30 },
  "dispatch-coordination": { min: 0, max: 30 },
};

function phToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dateText(value: unknown) {
  if (typeof value !== "string") return "-";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric" }).format(date);
}

function scalar(value: unknown, fallback = "-") {
  return value === null || value === undefined ? fallback : String(value);
}

function displayLabel(value: string | undefined, key: string) {
  return value || key.replace(/[-_]/g, " ").replace(/\b\w/g, character => character.toUpperCase());
}

function displayDirection(value: string) {
  if (value === "AT_LEAST") return "At least";
  if (value === "AT_MOST") return "At most";
  if (value === "TRACK_ONLY") return "Track only";
  return displayLabel(undefined, value);
}

function displayUnit(value: string | undefined) {
  if (value === "PERCENT") return "Percent";
  if (value === "PESOS_PER_CASE") return "Pesos / case";
  if (value === "PESOS") return "Pesos";
  if (value === "DAYS") return "Days";
  return value ? displayLabel(undefined, value) : "";
}

function DepartmentIcon({ departmentKey }: { departmentKey: string }) {
  const key = departmentKey.toLowerCase();
  const Icon = key === "logistics"
    ? Truck
    : key === "procurement"
      ? ShoppingCart
      : key === "sca"
        ? ClipboardCheck
        : key === "scco"
          ? UserCog
          : key.includes("inbound") || key.includes("outbound")
            ? Warehouse
            : Boxes;
  return <Icon className="size-5 text-primary" aria-hidden="true" />;
}

function cloneVersion(version: SupplyChainSettingsVersion): SupplyChainSettingsVersion {
  return {
    effectiveFrom: phToday(),
    overallTargetPercent: version.overallTargetPercent,
    reason: "",
    departments: version.departments.map(department => ({
      key: department.key,
      label: department.label,
      weight: department.weight,
      kpis: department.kpis.map(kpi => ({ ...kpi })),
    })),
  };
}

function KpiSettingEditor({
  department,
  kpi,
  onChange,
}: {
  department: SupplyChainSettingsDepartment;
  kpi: SupplyChainSettingsKpi;
  onChange: (update: Partial<SupplyChainSettingsKpi>) => void;
}) {
  const rule = dayRules[kpi.key];
  const trackOnly = kpi.direction === "TRACK_ONLY";

  return (
    <div className="grid items-start gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[minmax(0,1fr)_110px_120px]">
      <div className="min-w-0 sm:row-span-2 sm:pt-1">
        <p className="font-medium">{displayLabel(kpi.label, kpi.key)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {displayDirection(kpi.direction)}{kpi.unit ? ` · ${displayUnit(kpi.unit)}` : ""}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`weight-${department.key}-${kpi.key}`}>Weight</Label>
        <Input
          id={`weight-${department.key}-${kpi.key}`}
          type="number"
          min="0"
          step="0.01"
          disabled={trackOnly}
          value={trackOnly ? 0 : kpi.weight}
          onChange={event => onChange({ weight: Number(event.target.value) })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`target-${department.key}-${kpi.key}`}>Target</Label>
        <Input
          id={`target-${department.key}-${kpi.key}`}
          type="number"
          min="0"
          max="100"
          step="0.01"
          disabled={trackOnly}
          value={trackOnly ? "" : kpi.target ?? ""}
          onChange={event => onChange({ target: event.target.value === "" ? null : Number(event.target.value) })}
        />
      </div>
      {rule && (
        <div className="space-y-1.5 sm:col-start-2 sm:col-span-2">
          <Label htmlFor={`rule-${department.key}-${kpi.key}`}>
            Rule days{ kpi.ruleDaysMeaning ? ` · ${kpi.ruleDaysMeaning}` : ""}
          </Label>
          <Input
            id={`rule-${department.key}-${kpi.key}`}
            type="number"
            min={rule.min}
            max={rule.max}
            step="1"
            value={kpi.ruleDays ?? ""}
            onChange={event => onChange({ ruleDays: event.target.value === "" ? null : Number(event.target.value) })}
          />
        </div>
      )}
    </div>
  );
}

export default function SupplyChainKpiSettingsPage() {
  const [settings, setSettings] = useState<SupplyChainSettings | null>(null);
  const [draft, setDraft] = useState<SupplyChainSettingsVersion | null>(null);
  const [history, setHistory] = useState<SupplyChainSettingsVersion[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function loadSettings() {
    const result = await fetchSupplyChainSettings();
    setSettings(result);
    if (result.current) setDraft(cloneVersion(result.current));
  }

  useEffect(() => {
    loadSettings().catch(reason => setError(reason instanceof Error ? reason.message : "Unable to load Supply Chain settings."));
  }, []);

  async function loadHistory() {
    setBusy(true);
    setError("");
    try {
      setHistory(await fetchSupplyChainSettingsHistory());
      setHistoryLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load settings history.");
    } finally {
      setBusy(false);
    }
  }

  const current = settings?.current ?? null;
  const next = settings?.next ?? null;
  const timeline = useMemo(() => {
    const versions = history.length
      ? history
      : [current, next].filter((item): item is SupplyChainSettingsVersion => Boolean(item));
    return [...versions].filter(version => !version.cancelledAt).sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)));
  }, [current, history, next]);
  const totalWeight = draft?.departments.reduce((total, department) => total + department.weight, 0) ?? 0;

  function updateDepartment(key: string, update: Partial<SupplyChainSettingsDepartment>) {
    setDraft(value => value ? ({
      ...value,
      departments: value.departments.map(department => department.key === key ? { ...department, ...update } : department),
    }) : value);
  }

  function updateKpi(departmentKey: string, kpiKey: string, update: Partial<SupplyChainSettingsKpi>) {
    setDraft(value => value ? ({
      ...value,
      departments: value.departments.map(department => department.key !== departmentKey
        ? department
        : { ...department, kpis: department.kpis.map(kpi => kpi.key === kpiKey ? { ...kpi, ...update } : kpi) }),
    }) : value);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const issues: string[] = [];
    const today = phToday();
    const min = `${today.slice(0, 7)}-01`;
    const maxDate = new Date(`${today}T00:00:00Z`);
    maxDate.setUTCFullYear(maxDate.getUTCFullYear() + 1);
    const max = maxDate.toISOString().slice(0, 10);

    if (draft.effectiveFrom < min || draft.effectiveFrom > max) issues.push(`effectiveFrom must be between ${min} and ${max}.`);
    if (!Number.isFinite(draft.overallTargetPercent) || draft.overallTargetPercent <= 0 || draft.overallTargetPercent > 100) issues.push("overallTargetPercent must be above 0 and at most 100.");
    if (!draft.departments.some(department => department.weight > 0)) issues.push("At least one department must have a weight above 0.");

    for (const department of draft.departments) {
      if (!Number.isFinite(department.weight) || department.weight < 0) issues.push(`${department.key}: department weight must be 0 or more.`);
      if (department.weight > 0 && !department.kpis.some(kpi => kpi.weight > 0)) issues.push(`${department.key}: a weighted department needs a weighted KPI.`);
      for (const kpi of department.kpis) {
        if (!Number.isFinite(kpi.weight) || kpi.weight < 0) issues.push(`${department.key}/${kpi.key}: weight must be 0 or more.`);
        if (kpi.direction === "TRACK_ONLY") {
          if (kpi.weight !== 0 || kpi.target !== null) issues.push(`${department.key}/${kpi.key}: tracking KPIs must have zero weight and no target.`);
        } else if (kpi.target === null || !Number.isFinite(kpi.target) || kpi.target < 0 || kpi.target > 100) {
          issues.push(`${department.key}/${kpi.key}: target must be between 0 and 100.`);
        }
        const rule = dayRules[kpi.key];
        if (rule && kpi.ruleDays !== null && kpi.ruleDays !== undefined && (!Number.isInteger(kpi.ruleDays) || kpi.ruleDays < rule.min || kpi.ruleDays > rule.max)) issues.push(`${department.key}/${kpi.key}: rule days must be between ${rule.min} and ${rule.max}.`);
      }
    }

    if (issues.length) {
      setError(issues.join(" "));
      return;
    }

    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await saveSupplyChainSettings({
        effectiveFrom: draft.effectiveFrom,
        overallTargetPercent: draft.overallTargetPercent,
        reason: draft.reason || "",
        departments: draft.departments.map(department => ({
          key: department.key,
          weight: department.weight,
          kpis: department.kpis.map(kpi => ({
            key: kpi.key,
            weight: kpi.direction === "TRACK_ONLY" ? 0 : kpi.weight,
            direction: kpi.direction,
            ...(kpi.direction !== "TRACK_ONLY" ? { target: kpi.target } : {}),
            ...(kpi.ruleDays === null || kpi.ruleDays === undefined ? {} : { ruleDays: kpi.ruleDays }),
          })),
        })),
      });
      setSaved(true);
      await loadSettings();
      if (historyLoaded) await loadHistory();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save settings version.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelVersion(id?: number) {
    if (!id || !window.confirm(`Cancel scheduled version ${id}? This will remain in the audit history.`)) return;
    setBusy(true);
    setError("");
    try {
      await cancelSupplyChainSettings(id);
      await loadSettings();
      if (historyLoaded) await loadHistory();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to cancel settings version.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-medium text-primary"><Settings2 className="size-4" />Dashboard configuration</div>
          <h1 className="text-3xl font-semibold tracking-tight">Supply Chain KPI settings</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">Configure department and KPI weights, targets, day rules, and effective-dated versions.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button asChild variant="outline"><Link href="/bia/scm/supply-chain-kpi"><ArrowLeft className="mr-2 size-4" />Back to dashboard</Link></Button>
          <Button variant="outline" disabled={busy} onClick={() => { setBusy(true); setError(""); loadSettings().catch(reason => setError(reason instanceof Error ? reason.message : "Refresh failed.")).finally(() => setBusy(false)); }}><RefreshCw className={`mr-2 size-4 ${busy ? "animate-spin" : ""}`} />Refresh</Button>
        </div>
      </header>

      {error && <Alert variant="destructive"><AlertCircle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      {!settings && !error && <div role="status" className="flex items-center gap-2 rounded-lg border bg-card p-6 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading Supply Chain KPI configuration…</div>}

      {settings && <>
        {!settings.editable && <p className="rounded-lg border p-3 text-sm text-muted-foreground">Read-only access. The backend has not enabled settings management for this company.</p>}

        {current && <Card>
          <CardHeader className="border-b bg-muted/20 pb-4"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><SlidersHorizontal className="size-5 text-primary" />Current configuration</CardTitle><CardDescription className="mt-1">The version used to score report periods ending in its effective window.</CardDescription></div><Badge variant="outline"><ShieldCheck className="mr-1 size-3.5" />{settings.editable ? "Managed" : "Read-only"}</Badge></div></CardHeader>
          <CardContent className="space-y-5 pt-5">
            <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border bg-background p-4"><div className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarClock className="size-4" />Effective from</div><p className="mt-2 text-lg font-semibold">{dateText(current.effectiveFrom)}</p></div><div className="rounded-xl border bg-background p-4"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Target className="size-4" />Overall target</div><p className="mt-2 text-lg font-semibold">{current.overallTargetPercent}%</p></div></div>
            <Separator />
            <div><div className="mb-3 flex items-center justify-between"><div><h3 className="text-sm font-semibold">Department weight distribution</h3><p className="text-xs text-muted-foreground">Weights are relative and do not need to total 100.</p></div><Badge variant="secondary">{totalWeight.toFixed(2)} total <Check className="ml-1 size-3" /></Badge></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{current.departments.map(department => <div key={department.key} className="rounded-lg border p-3"><div className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2"><DepartmentIcon departmentKey={department.key} />{displayLabel(department.label, department.key)}</span><span className="font-medium tabular-nums">{department.weight}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary/75" style={{ width: `${Math.min(100, Math.max(0, department.weight))}%` }} /></div></div>)}</div></div>
          </CardContent>
        </Card>}

        {settings.editable && draft && <Card>
          <CardHeader><CardTitle>Create a settings version</CardTitle><CardDescription>Prefilled from the current version. Saving creates a new version; it never overwrites history.</CardDescription></CardHeader>
          <CardContent><form onSubmit={save} className="space-y-6" noValidate>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div className="space-y-2"><Label htmlFor="scm-effectiveFrom">Effective from (PH time)</Label><Input id="scm-effectiveFrom" type="date" value={draft.effectiveFrom} onChange={event => setDraft(value => value ? { ...value, effectiveFrom: event.target.value } : value)} /></div><div className="space-y-2"><Label htmlFor="scm-overallTarget">Overall target (%)</Label><Input id="scm-overallTarget" type="number" min="0.01" max="100" step="0.01" value={draft.overallTargetPercent} onChange={event => setDraft(value => value ? { ...value, overallTargetPercent: Number(event.target.value) } : value)} /></div><div className="space-y-2"><Label htmlFor="scm-reason">Reason</Label><Input id="scm-reason" maxLength={500} value={draft.reason || ""} onChange={event => setDraft(value => value ? { ...value, reason: event.target.value } : value)} /></div></div>
            <div className="space-y-5"><h3 className="font-medium">Department and KPI weights</h3>{draft.departments.map(department => <fieldset key={department.key} className="space-y-4 rounded-xl border p-4"><legend className="px-2"><span className="flex items-center gap-2 text-lg font-semibold"><DepartmentIcon departmentKey={department.key} />{displayLabel(department.label, department.key)}</span></legend><div className="max-w-xs space-y-2"><Label htmlFor={`department-${department.key}`}>Department weight</Label><Input id={`department-${department.key}`} type="number" min="0" step="0.01" value={department.weight} onChange={event => updateDepartment(department.key, { weight: Number(event.target.value) })} /></div><div className="grid gap-3 lg:grid-cols-2">{department.kpis.map(kpi => <KpiSettingEditor key={kpi.key} department={department} kpi={kpi} onChange={update => updateKpi(department.key, kpi.key, update)} />)}</div></fieldset>)}</div>
            {saved && <p role="status" className="rounded border p-3 text-sm">Version saved successfully.</p>}
            <Button disabled={busy} type="submit">{busy ? "Saving…" : "Save new version"}</Button>
          </form></CardContent>
        </Card>}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b bg-muted/20"><div><CardTitle className="flex items-center gap-2"><History className="size-5 text-primary" />Version history</CardTitle><CardDescription className="mt-1">Audit trail of saved and cancelled configurations.</CardDescription></div><Button variant="outline" size="sm" disabled={busy || !settings.editable} onClick={loadHistory}>{busy ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <History className="mr-2 size-4" />}{historyLoaded ? "Refresh history" : "Load history"}</Button></CardHeader>
          <CardContent className="pt-4">{!historyLoaded ? <div className="rounded-lg border border-dashed px-4 py-8 text-center"><History className="mx-auto mb-2 size-6 text-muted-foreground" /><p className="text-sm font-medium">Version history is ready</p><p className="mt-1 text-sm text-muted-foreground">Load the audit trail to review prior changes.</p></div> : history.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No versions found.</p> : <Table><TableHeader><TableRow><TableHead>Version</TableHead><TableHead>Effective from</TableHead><TableHead>Target</TableHead><TableHead>Reason</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{history.map(version => { const cancelled = Boolean(version.cancelledAt); const future = String(version.effectiveFrom) > phToday(); const canCancel = Boolean(settings.editable && !cancelled && future && version.id); return <TableRow key={String(version.id)} className={cancelled ? "opacity-60" : ""}><TableCell className="font-medium">v{scalar(version.id)}</TableCell><TableCell>{dateText(version.effectiveFrom)}</TableCell><TableCell>{version.overallTargetPercent}%</TableCell><TableCell className="max-w-[260px] truncate" title={scalar(version.reason, "No reason provided")}>{scalar(version.reason, "-")}</TableCell><TableCell><Badge variant={cancelled ? "outline" : future ? "secondary" : "outline"}>{cancelled ? "Cancelled" : future ? "Scheduled" : "Effective"}</Badge></TableCell><TableCell className="text-right">{canCancel && <Button size="sm" variant="outline" disabled={busy} onClick={() => cancelVersion(version.id)}>Cancel version</Button>}</TableCell></TableRow>; })}</TableBody></Table>}</CardContent>
        </Card>

        {timeline.length > 0 && <Card><CardHeader className="border-b bg-muted/20 pb-4"><CardTitle className="flex items-center gap-2"><CalendarClock className="size-5 text-primary" />Effective timeline</CardTitle><CardDescription>Settings are selected using the last day of the report period.</CardDescription></CardHeader><CardContent className="pt-5"><ol className="relative space-y-0">{timeline.map((version, index) => <li key={`${String(version.id)}-${version.effectiveFrom}`} className="relative min-h-20 pb-5 pl-8 last:min-h-0 last:pb-0">{index < timeline.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[7px] top-3 w-px bg-border" />}<span aria-hidden="true" className="absolute left-0 top-1 size-4 rounded-full border-4 border-primary bg-background" /><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">v{scalar(version.id)}</p><p className="mt-1 font-medium">Effective {dateText(version.effectiveFrom)}</p><p className="text-sm text-muted-foreground">Target {version.overallTargetPercent}% {version.reason ? `· ${version.reason}` : ""}</p></li>)}</ol></CardContent></Card>}
      </>}
    </main>
  );
}
