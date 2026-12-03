"use client";

import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CalendarClock, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { cn, titleCase } from "@/lib/utils";

import type { ProspectGroupedItem, ProspectStatus } from "../types";
import { formatSchedule, formatScheduleDayMonth } from "../utils/datetime";
import {
  FOLLOW_UP_TERMINAL_LABEL,
  SCHEDULE_URGENCY_PILL,
  formatScheduleRelative,
  getScheduleUrgency,
} from "../utils/schedule";
import { ProspectStatusBadge } from "./ProspectStatusBadge";
import { ProbabilityBadge } from "./ProbabilityBadge";

type ProspectingBiaTableProps = {
  data: ProspectGroupedItem[];
  onSelectCustomer: (id: number) => void;
  /** Schedule only matters for Contacted / All views. */
  showSchedule: boolean;
};

/** Column widths, rebalanced depending on whether the Schedule column renders. */
const COLUMN_WIDTHS = {
  withSchedule: {
    salesman: "w-[22%]",
    area: "w-[12%]",
    storeType: "w-[13%]",
    customer: "w-[17%]",
    probability: "w-[10%]",
    status: "w-[11%]",
    schedule: "w-[15%]",
  },
  withoutSchedule: {
    salesman: "w-[24%]",
    area: "w-[14%]",
    storeType: "w-[16%]",
    customer: "w-[20%]",
    probability: "w-[12%]",
    status: "w-[14%]",
    schedule: "w-[16%]",
  },
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const PAGE_SIZE_STORAGE_KEY = "fm.prospecting-bia.prospecting.rows";

/**
 * Merged-cell shell. Row height is driven by padding plus the tallest inline
 * badge, so both stay small — `py-1.5` keeps a row near 32px.
 */
const HEAD_CELL =
  "sticky top-0 z-10 h-8 border-r border-b border-border bg-muted px-3 text-xs font-semibold text-foreground";
const CELL = "border-r border-b border-border px-3 py-1.5 align-middle text-xs";

/** Store-type pill. Buckets map to semantic tokens, never raw palette colours. */
const STORE_TYPE_TONE: Record<string, string> = {
  warning: "border-warning/25 bg-warning/10 text-warning",
  info: "border-info/25 bg-info/10 text-info",
  success: "border-success/25 bg-success/10 text-success",
  primary: "border-primary/25 bg-primary/10 text-primary",
  muted: "border-border bg-muted text-muted-foreground",
};

function storeTypeTone(storeTypeName: string) {
  const clean = storeTypeName.trim().toLowerCase();
  if (clean.includes("market") || clean.includes("stall")) return STORE_TYPE_TONE.warning;
  if (clean.includes("grocery") || clean.includes("grocer") || clean.includes("supermarket"))
    return STORE_TYPE_TONE.info;
  if (clean.includes("convenience") || clean.includes("minimart") || clean.includes("store"))
    return STORE_TYPE_TONE.success;
  if (clean.includes("wholesale") || clean.includes("dealer")) return STORE_TYPE_TONE.primary;
  return STORE_TYPE_TONE.muted;
}

/** Follow-up schedule cell — colour-coded by urgency (overdue / soon / later). */
function ScheduleCell({
  schedule,
  nowMs,
  status,
}: {
  schedule: string | null;
  nowMs: number | null;
  status: ProspectStatus;
}) {
  if (!schedule) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  // A finished follow-up states its outcome rather than a stale pending date.
  const terminal = FOLLOW_UP_TERMINAL_LABEL[status];
  if (terminal) {
    return (
      <Badge
        variant="outline"
        title={`Follow-up ${terminal.toLowerCase()} · was scheduled ${formatSchedule(schedule)}`}
        className={cn(
          "border px-1.5 py-0 text-[11px] font-semibold whitespace-nowrap",
          status === "converted"
            ? "border-success/30 bg-success/10 text-success"
            : "border-border bg-muted text-muted-foreground"
        )}
      >
        {terminal}
      </Badge>
    );
  }

  // Urgency applies whenever a follow-up is still live — a contacted prospect
  // that carries a schedule counts too (rows predating the follow-up status).
  const actionable = status === "contacted" || status === "follow-up";
  const urgency = actionable ? getScheduleUrgency(schedule, nowMs) : "none";
  const relative = formatScheduleRelative(schedule, nowMs);

  return (
    <div className="flex items-center gap-1.5">
      <Badge
        variant="outline"
        title={
          relative
            ? `${formatSchedule(schedule)} (${relative})`
            : formatSchedule(schedule)
        }
        className={cn(
          "gap-1 border px-1.5 py-0 text-[11px] font-semibold whitespace-nowrap",
          SCHEDULE_URGENCY_PILL[urgency]
        )}
      >
        <CalendarClock className="size-2.5" />
        {formatScheduleDayMonth(schedule)}
      </Badge>
      {relative && (
        <span
          className={cn(
            "truncate text-[10px]",
            urgency === "overdue" ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {relative}
        </span>
      )}
    </div>
  );
}

type RowSpans = {
  salesman: Record<number, number>;
  province: Record<number, number>;
  storeType: Record<number, number>;
};

/** Counts consecutive runs per column so the first row of each run renders the merged cell. */
function buildRowSpans(rows: ProspectGroupedItem[]): RowSpans {
  const salesman: Record<number, number> = {};
  const province: Record<number, number> = {};
  const storeType: Record<number, number> = {};

  let i = 0;
  while (i < rows.length) {
    let j = i;
    // salesman_id, not the name: the master table holds several records per person
    // (P.J. Sales is 93 PANG-KAS, 1002 PANG-SJDE), and each record groups on its own.
    while (j < rows.length && rows[j].salesmanId === rows[i].salesmanId) j++;
    salesman[i] = j - i;

    let k = i;
    while (k < j) {
      let l = k;
      while (l < j && rows[l].province === rows[k].province) l++;
      province[k] = l - k;

      let m = k;
      while (m < l) {
        let n = m;
        while (n < l && rows[n].storeTypeName === rows[m].storeTypeName) n++;
        storeType[m] = n - m;
        m = n;
      }

      k = l;
    }

    i = j;
  }

  return { salesman, province, storeType };
}

export default function ProspectingBiaTable({ data, onSelectCustomer, showSchedule }: ProspectingBiaTableProps) {
  const w = showSchedule ? COLUMN_WIDTHS.withSchedule : COLUMN_WIDTHS.withoutSchedule;

  // "Now" captured after mount (keeps render pure) for schedule urgency.
  const [nowMs, setNowMs] = React.useState<number | null>(null);
  React.useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const [pageSize, setPageSize] = React.useState(10);
  const [page, setPage] = React.useState(1);
  const [pageInput, setPageInput] = React.useState("1");

  // The page size is a per-table preference (QA §11), so it survives a reload.
  // Written only when the user picks one — a mount-time write would clobber the
  // stored value before this effect had read it.
  React.useEffect(() => {
    const stored = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if (PAGE_SIZE_OPTIONS.includes(stored)) setPageSize(stored);
  }, []);

  // Pages hold exactly `pageSize` rows; a merge that would cross the page edge
  // simply restarts on the next page.
  React.useEffect(() => {
    setPage(1);
  }, [data, pageSize]);

  const totalRows = data.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pageRows = React.useMemo(
    () => data.slice(startIndex, startIndex + pageSize),
    [data, startIndex, pageSize]
  );

  React.useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const commitPage = () => {
    const typed = Number(pageInput);
    const next = Number.isFinite(typed)
      ? Math.min(Math.max(1, Math.trunc(typed)), totalPages)
      : currentPage;
    setPage(next);
    setPageInput(String(next));
  };

  const rowSpans = React.useMemo(() => buildRowSpans(pageRows), [pageRows]);

  if (totalRows === 0) {
    return (
      <Card className="border">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No Prospecting Records</EmptyTitle>
              <EmptyDescription>Try adjusting your filter selections.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border shadow-xs overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between border-b bg-muted/30 px-4 py-3">
        <CardTitle className="text-base font-bold tracking-tight text-foreground">
          Prospecting Grouped View
        </CardTitle>
        <Badge variant="outline" className="text-xs font-semibold py-0.5">
          {totalRows} unique records
        </Badge>
      </CardHeader>
      <CardContent className="p-0">
        {/* The inner `table-container` div (from ui/table) scrolls on the x axis
            only, which stops the sticky header from sticking. Neutralise it so
            this div is the single scroll container for both axes. */}
        <div className="max-h-[60vh] overflow-auto [&_[data-slot=table-container]]:overflow-visible">
          <Table className="w-full table-fixed border-separate border-spacing-0 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:first-child]:pl-4 [&_th:last-child]:pr-4">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={cn(HEAD_CELL, w.salesman, "border-l-4 border-l-primary")}>
                  Salesman
                </TableHead>
                <TableHead className={cn(HEAD_CELL, w.area)}>Area (Province)</TableHead>
                <TableHead className={cn(HEAD_CELL, w.storeType)}>Store Type</TableHead>
                <TableHead className={cn(HEAD_CELL, w.customer)}>Customer Name</TableHead>
                <TableHead className={cn(HEAD_CELL, w.probability)}>Probability</TableHead>
                <TableHead className={cn(HEAD_CELL, w.status, !showSchedule && "border-r-0")}>
                  Status
                </TableHead>
                {showSchedule && (
                  <TableHead className={cn(HEAD_CELL, w.schedule, "border-r-0")}>Schedule</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((item, idx) => {
                const salesmanSpan = rowSpans.salesman[idx];
                const provinceSpan = rowSpans.province[idx];
                const storeTypeSpan = rowSpans.storeType[idx];
                const customerLabel = titleCase(item.customerName);

                return (
                  <TableRow key={item.id} className="hover:bg-muted/20">
                    {salesmanSpan > 0 && (
                      <TableCell
                        rowSpan={salesmanSpan}
                        className={cn(CELL, "border-l-4 border-l-primary bg-card")}
                      >
                        <div className="flex items-center gap-2">
                          <div className="flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-[10px] font-black text-primary select-none">
                            {item.salesmanName
                              .split(/\s+/)
                              .map((part) => part.charAt(0))
                              .join("")
                              .slice(0, 2)}
                          </div>
                          <span
                            className="block truncate text-xs font-bold text-foreground"
                            title={
                              item.salesmanCode
                                ? `${item.salesmanName} (${item.salesmanCode})`
                                : item.salesmanName
                            }
                          >
                            {item.salesmanName}
                          </span>
                          {item.salesmanCode && (
                            <span className="block truncate text-[10px] text-muted-foreground">
                              {item.salesmanCode}
                            </span>
                          )}
                        </div>
                      </TableCell>
                    )}

                    {provinceSpan > 0 && (
                      <TableCell rowSpan={provinceSpan} className={cn(CELL, "bg-muted/10")}>
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <MapPin className="size-3 shrink-0 text-primary" />
                          <span
                            className="truncate text-xs font-semibold text-foreground/80"
                            title={titleCase(item.province)}
                          >
                            {titleCase(item.province)}
                          </span>
                        </span>
                      </TableCell>
                    )}

                    {storeTypeSpan > 0 && (
                      <TableCell rowSpan={storeTypeSpan} className={CELL}>
                        <Badge
                          variant="outline"
                          title={titleCase(item.storeTypeName)}
                          className={cn(
                            "max-w-full border px-1.5 py-0 text-[11px] font-semibold",
                            storeTypeTone(item.storeTypeName)
                          )}
                        >
                          <span className="truncate">{titleCase(item.storeTypeName)}</span>
                        </Badge>
                      </TableCell>
                    )}

                    {/* Customer Name column — the entire cell opens the detail dialog */}
                    <TableCell className="border-r border-b border-border p-0">
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(item.id)}
                        title={customerLabel}
                        aria-label={`View details for ${customerLabel}`}
                        className="flex h-full w-full items-center px-3 py-1.5 text-left text-xs font-medium text-foreground underline-offset-4 transition-colors hover:bg-muted/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <span className="block min-w-0 truncate">{customerLabel}</span>
                      </button>
                    </TableCell>

                    <TableCell className={CELL}>
                      <ProbabilityBadge value={item.probability} />
                    </TableCell>

                    <TableCell className={cn(CELL, !showSchedule && "border-r-0")}>
                      <ProspectStatusBadge status={item.status} />
                    </TableCell>

                    {showSchedule && (
                      <TableCell className={cn(CELL, "border-r-0")}>
                        <ScheduleCell schedule={item.schedule} nowMs={nowMs} status={item.status} />
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 px-4 py-3 text-xs text-muted-foreground">
          <span>
            Showing {startIndex + 1}–{startIndex + pageRows.length} of {totalRows}
          </span>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span>Rows per page</span>
              <Select
                value={String(pageSize)}
                onValueChange={(value) => {
                  setPageSize(Number(value));
                  window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, value);
                }}
              >
                <SelectTrigger aria-label="Rows per page" className="h-8 w-18 bg-background text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Previous page"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Input
                  aria-label="Page number"
                  inputMode="numeric"
                  className="h-8 w-12 bg-background text-center text-xs tabular-nums"
                  value={pageInput}
                  onChange={(event) => setPageInput(event.target.value)}
                  onBlur={commitPage}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") commitPage();
                  }}
                />
                <span>of {totalPages}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Next page"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
