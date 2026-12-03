"use client";

import React, { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import {
  FileSpreadsheet,
  FileText,
  Table as TableIcon,
  Download,
  CheckCheck,
  Sparkles,
  Layers,
  Building2,
  Briefcase,
  User,
  ShieldCheck,
  Coins,
  Loader2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  ListOrdered,
  RotateCcw,
  X,
  GripVertical,
  Clock,
  Eye,
  Search,
} from "lucide-react";
import { IntercompanyEmployeeMasterlistRecord } from "../types";
import {
  EXPORT_COLUMNS,
  EXPORT_PRESETS,
  exportToExcel,
  exportToPdf,
  exportToCsvCustom,
  ExportCategory,
  ColumnAlignment,
} from "../utils/exportEngine";

interface EmployeeMasterlistExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filteredRecords: IntercompanyEmployeeMasterlistRecord[];
  allRecords: IntercompanyEmployeeMasterlistRecord[];
}

type ExportFormat = "excel" | "pdf" | "csv";
type ExportScope = "filtered" | "all";
type ViewMode = "fields" | "order" | "preview";

const CATEGORY_META: Record<
  ExportCategory,
  { label: string; shortLabel: string; icon: React.ElementType; color: string }
> = {
  identification: {
    label: "Identification & Codes",
    shortLabel: "ID & Codes",
    icon: Layers,
    color: "text-blue-600 dark:text-blue-400",
  },
  organization: {
    label: "Company & Organization",
    shortLabel: "Organization",
    icon: Building2,
    color: "text-cyan-600 dark:text-cyan-400",
  },
  employment: {
    label: "Employment & Roster",
    shortLabel: "Employment",
    icon: Briefcase,
    color: "text-emerald-600 dark:text-emerald-400",
  },
  personal: {
    label: "Personal & Contact Profile",
    shortLabel: "Personal",
    icon: User,
    color: "text-amber-600 dark:text-amber-400",
  },
  government: {
    label: "Government IDs (SSS, PhilHealth, TIN)",
    shortLabel: "Gov. IDs",
    icon: ShieldCheck,
    color: "text-purple-600 dark:text-purple-400",
  },
  wage: {
    label: "User Wage Management",
    shortLabel: "Wage & Payroll",
    icon: Coins,
    color: "text-rose-600 dark:text-rose-400",
  },
  schedule: {
    label: "Work Schedule & Flexible Time",
    shortLabel: "Schedule",
    icon: Clock,
    color: "text-orange-600 dark:text-orange-400",
  },
};

interface SortableColumnRowProps {
  id: string;
  col: (typeof EXPORT_COLUMNS)[number];
  index: number;
  total: number;
  align: ColumnAlignment;
  meta: (typeof CATEGORY_META)[keyof typeof CATEGORY_META];
  onAlignmentChange: (id: string, align: ColumnAlignment) => void;
  onMoveTop: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onMoveBottom: (id: string) => void;
  onRemove: (id: string) => void;
}

function SortableColumnRow({
  id,
  col,
  index,
  total,
  align,
  meta,
  onAlignmentChange,
  onMoveTop,
  onMoveUp,
  onMoveDown,
  onMoveBottom,
  onRemove,
}: SortableColumnRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const Icon = meta.icon;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border transition-all text-xs select-none",
        isDragging
          ? "border-cyan-500 bg-cyan-500/15 dark:bg-cyan-500/20 shadow-lg z-50 opacity-95 scale-[1.01]"
          : "border-border/70 bg-card hover:border-border hover:bg-muted/30"
      )}
    >
      {/* Left: Drag Handle + Rank + Category Icon + Title */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          title="Drag up or down to reorder"
          className="p-1 rounded-md cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground hover:bg-muted transition touch-none"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <span className="flex h-5 min-w-[26px] px-1 shrink-0 items-center justify-center rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-bold text-[10px] border border-cyan-500/30 font-mono">
          #{index + 1}
        </span>

        <Icon className={cn("h-3.5 w-3.5 shrink-0", meta.color)} />

        <div className="min-w-0 flex items-center gap-2 truncate">
          <span className="font-semibold text-foreground truncate">
            {col.label}
          </span>
          <span className="text-[10px] text-muted-foreground shrink-0 hidden md:inline">
            • {meta.shortLabel}
          </span>
        </div>
      </div>

      {/* Right: Inline Alignment + Reorder Controls + Remove */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Per-column Alignment Segmented Control */}
        <div
          className="flex items-center rounded-lg border border-border/70 bg-muted/40 p-0.5"
          title="Column text alignment"
        >
          {(["left", "center", "right"] as ColumnAlignment[]).map((dir) => {
            const AlignIcon =
              dir === "left"
                ? AlignLeft
                : dir === "center"
                ? AlignCenter
                : AlignRight;
            const active = align === dir;
            return (
              <button
                key={dir}
                type="button"
                onClick={() => onAlignmentChange(col.id, dir)}
                title={`Align ${dir}`}
                className={cn(
                  "p-1 rounded-md transition-colors cursor-pointer",
                  active
                    ? "bg-cyan-600 text-white dark:bg-cyan-500 shadow-2xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/70"
                )}
              >
                <AlignIcon className="h-3 w-3" />
              </button>
            );
          })}
        </div>

        {/* Nudge & Jump Buttons */}
        <div className="hidden sm:flex items-center gap-0.5 rounded-lg border border-border/60 bg-background/60 p-0.5">
          <button
            type="button"
            title="Move to Top"
            disabled={index === 0}
            onClick={() => onMoveTop(col.id)}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition cursor-pointer"
          >
            <ChevronsUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Move Up"
            disabled={index === 0}
            onClick={() => onMoveUp(col.id)}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Move Down"
            disabled={index === total - 1}
            onClick={() => onMoveDown(col.id)}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Move to Bottom"
            disabled={index === total - 1}
            onClick={() => onMoveBottom(col.id)}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-25 disabled:pointer-events-none transition cursor-pointer"
          >
            <ChevronsDown className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          title="Remove column from export"
          onClick={() => onRemove(col.id)}
          className="p-1.5 rounded-lg text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function EmployeeMasterlistExportModal({
  open,
  onOpenChange,
  filteredRecords,
  allRecords,
}: EmployeeMasterlistExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>("excel");
  const [scope, setScope] = useState<ExportScope>("filtered");
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [isExporting, setIsExporting] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("fields");
  const [fieldSearch, setFieldSearch] = useState("");
  const [previewLimit, setPreviewLimit] = useState<number>(15);

  // Selected columns (preserves exact user order)
  const [selectedColumnIds, setSelectedColumnIds] = useState<string[]>(() =>
    EXPORT_COLUMNS.filter((c) => c.defaultSelected).map((c) => c.id)
  );

  // Per-column alignments
  const [columnAlignments, setColumnAlignments] = useState<Record<string, ColumnAlignment>>(() => {
    const initial: Record<string, ColumnAlignment> = {};
    EXPORT_COLUMNS.forEach((col) => {
      initial[col.id] = col.defaultAlignment;
    });
    return initial;
  });

  const setColumnAlignment = (colId: string, align: ColumnAlignment) => {
    setColumnAlignments((prev) => ({
      ...prev,
      [colId]: align,
    }));
  };

  const setAllAlignments = (type: ColumnAlignment | "smart") => {
    setColumnAlignments(() => {
      const updated: Record<string, ColumnAlignment> = {};
      EXPORT_COLUMNS.forEach((col) => {
        updated[col.id] = type === "smart" ? col.defaultAlignment : type;
      });
      return updated;
    });
  };

  // Detect active preset
  const activePresetId = useMemo(() => {
    const currentKey = selectedColumnIds.join(",");
    const match = EXPORT_PRESETS.find((p) => p.columnIds.join(",") === currentKey);
    return match?.id ?? null;
  }, [selectedColumnIds]);

  // Ordered columns for preview
  const previewColumns = useMemo(() => {
    return selectedColumnIds
      .map((id) => EXPORT_COLUMNS.find((c) => c.id === id))
      .filter((col): col is (typeof EXPORT_COLUMNS)[number] => Boolean(col));
  }, [selectedColumnIds]);

  // Reordering helpers
  const moveColumnUp = (colId: string) => {
    setSelectedColumnIds((prev) => {
      const idx = prev.indexOf(colId);
      if (idx <= 0) return prev;
      return arrayMove(prev, idx, idx - 1);
    });
  };

  const moveColumnDown = (colId: string) => {
    setSelectedColumnIds((prev) => {
      const idx = prev.indexOf(colId);
      if (idx === -1 || idx >= prev.length - 1) return prev;
      return arrayMove(prev, idx, idx + 1);
    });
  };

  const moveColumnToTop = (colId: string) => {
    setSelectedColumnIds((prev) => {
      const idx = prev.indexOf(colId);
      if (idx <= 0) return prev;
      return [colId, ...prev.filter((id) => id !== colId)];
    });
  };

  const moveColumnToBottom = (colId: string) => {
    setSelectedColumnIds((prev) => {
      const idx = prev.indexOf(colId);
      if (idx === -1 || idx === prev.length - 1) return prev;
      return [...prev.filter((id) => id !== colId), colId];
    });
  };

  const resetColumnOrderToDefault = () => {
    setSelectedColumnIds((prev) =>
      EXPORT_COLUMNS.filter((col) => prev.includes(col.id)).map((col) => col.id)
    );
  };

  // DnD Sensors & Handler
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setSelectedColumnIds((items) => {
        const oldIndex = items.indexOf(String(active.id));
        const newIndex = items.indexOf(String(over.id));
        if (oldIndex !== -1 && newIndex !== -1) {
          return arrayMove(items, oldIndex, newIndex);
        }
        return items;
      });
    }
  };

  // Filtered & grouped columns for Step 1
  const groupedColumns = useMemo(() => {
    const query = fieldSearch.trim().toLowerCase();
    const map = new Map<ExportCategory, typeof EXPORT_COLUMNS>();
    EXPORT_COLUMNS.forEach((col) => {
      const meta = CATEGORY_META[col.category];
      if (
        query &&
        !col.label.toLowerCase().includes(query) &&
        !meta.label.toLowerCase().includes(query) &&
        !col.id.toLowerCase().includes(query)
      ) {
        return;
      }
      const list = map.get(col.category) || [];
      list.push(col);
      map.set(col.category, list);
    });
    return map;
  }, [fieldSearch]);

  const toggleColumn = (id: string) => {
    setSelectedColumnIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleCategory = (category: ExportCategory) => {
    const cols = groupedColumns.get(category) || [];
    const catIds = cols.map((c) => c.id);
    const allSelected = catIds.every((id) => selectedColumnIds.includes(id));

    if (allSelected) {
      setSelectedColumnIds((prev) => prev.filter((id) => !catIds.includes(id)));
    } else {
      setSelectedColumnIds((prev) => Array.from(new Set([...prev, ...catIds])));
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = EXPORT_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      setSelectedColumnIds(preset.columnIds);
    }
  };

  const selectAll = () => {
    setSelectedColumnIds(EXPORT_COLUMNS.map((c) => c.id));
  };

  const deselectAll = () => {
    setSelectedColumnIds([]);
  };

  const targetRecords = scope === "filtered" ? filteredRecords : allRecords;

  const handleExecuteExport = async () => {
    if (selectedColumnIds.length === 0 || targetRecords.length === 0) return;
    setIsExporting(true);

    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      const filenameBase = `intercompany_employee_masterlist_${dateStr}`;

      await new Promise((resolve) => setTimeout(resolve, 80));

      if (format === "excel") {
        exportToExcel(targetRecords, selectedColumnIds, {
          filename: `${filenameBase}.xlsx`,
          alignments: columnAlignments,
        });
      } else if (format === "pdf") {
        exportToPdf(targetRecords, selectedColumnIds, {
          orientation,
          filename: `${filenameBase}.pdf`,
          title: "Intercompany Employee Masterlist Directory",
          alignments: columnAlignments,
        });
      } else {
        exportToCsvCustom(targetRecords, selectedColumnIds, {
          filename: `${filenameBase}.csv`,
          alignments: columnAlignments,
        });
      }

      onOpenChange(false);
    } catch (err) {
      console.error("[Export Error]", err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-4xl lg:max-w-5xl h-[88vh] max-h-[820px] flex flex-col p-0 overflow-hidden bg-card border-border rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="shrink-0 bg-gradient-to-r from-cyan-500/10 via-blue-500/5 to-indigo-500/10 px-5 py-4 border-b border-border/60">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 shadow-2xs">
                <Download className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                  Custom Export Masterlist
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Pick your format, choose fields, drag to reorder &amp; align, then preview before downloading.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        {/* Compact Top Settings Strip: Format + Scope + Orientation */}
        <div className="shrink-0 px-5 py-3 bg-muted/25 border-b border-border/60 flex flex-wrap items-center justify-between gap-3">
          {/* Format Selector */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Format
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-muted/70 border border-border/70 gap-1">
              <button
                type="button"
                onClick={() => setFormat("excel")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                  format === "excel"
                    ? "bg-card text-emerald-700 dark:text-emerald-300 shadow-2xs border border-emerald-500/40"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/60 border border-transparent"
                )}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={() => setFormat("pdf")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                  format === "pdf"
                    ? "bg-card text-rose-700 dark:text-rose-300 shadow-2xs border border-rose-500/40"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/60 border border-transparent"
                )}
              >
                <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setFormat("csv")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                  format === "csv"
                    ? "bg-card text-cyan-700 dark:text-cyan-300 shadow-2xs border border-cyan-500/40"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/60 border border-transparent"
                )}
              >
                <TableIcon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* Scope & PDF Orientation */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Scope
              </span>
              <div className="inline-flex items-center p-1 rounded-xl bg-muted/70 border border-border/70 gap-1">
                <button
                  type="button"
                  onClick={() => setScope("filtered")}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    scope === "filtered"
                      ? "bg-card text-foreground shadow-2xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground border border-transparent"
                  )}
                >
                  Filtered ({filteredRecords.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    scope === "all"
                      ? "bg-card text-foreground shadow-2xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground border border-transparent"
                  )}
                >
                  All ({allRecords.length})
                </button>
              </div>
            </div>

            {format === "pdf" && (
              <div className="inline-flex items-center p-1 rounded-xl bg-muted/70 border border-border/70 gap-1">
                <button
                  type="button"
                  onClick={() => setOrientation("landscape")}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    orientation === "landscape"
                      ? "bg-card text-foreground shadow-2xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground border border-transparent"
                  )}
                >
                  Landscape
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation("portrait")}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    orientation === "portrait"
                      ? "bg-card text-foreground shadow-2xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground border border-transparent"
                  )}
                >
                  Portrait
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 3-Step Workflow Tab Bar */}
        <div className="shrink-0 px-5 pt-3.5 pb-2 bg-card flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border/70 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("fields")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                viewMode === "fields"
                  ? "bg-card text-foreground shadow-2xs font-bold border border-border/70"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              )}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold">
                1
              </span>
              <span>Select Fields</span>
              <Badge variant="secondary" className="px-1.5 py-0 h-4 text-[10px]">
                {selectedColumnIds.length}
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => setViewMode("order")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                viewMode === "order"
                  ? "bg-card text-foreground shadow-2xs font-bold border border-border/70"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              )}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                2
              </span>
              <span>Order &amp; Align</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode("preview")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                viewMode === "preview"
                  ? "bg-card text-foreground shadow-2xs font-bold border border-border/70"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              )}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                3
              </span>
              <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Preview Output</span>
            </button>
          </div>

          {/* Contextual Right Action */}
          {viewMode === "fields" && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={selectAll}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 transition cursor-pointer"
              >
                Select All ({EXPORT_COLUMNS.length})
              </button>
              <button
                type="button"
                onClick={deselectAll}
                disabled={selectedColumnIds.length === 0}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted border border-border/60 disabled:opacity-40 transition cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {viewMode === "order" && selectedColumnIds.length > 1 && (
            <button
              type="button"
              onClick={resetColumnOrderToDefault}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted border border-border/60 transition cursor-pointer font-medium"
              title="Reset column order to default category arrangement"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Default Order</span>
            </button>
          )}

          {viewMode === "preview" && targetRecords.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span>Preview rows:</span>
              {[10, 15, 25, 50].map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() => setPreviewLimit(limit)}
                  className={cn(
                    "px-2 py-0.5 rounded-md font-semibold border transition cursor-pointer",
                    previewLimit === limit
                      ? "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40"
                      : "bg-background text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted"
                  )}
                >
                  {limit}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main Workspace (Flex-1, Single Clean Scroll Area per Tab) */}
        <div className="flex-1 min-h-0 px-5 pb-4 flex flex-col gap-3 overflow-hidden">
          {/* STEP 1: SELECT FIELDS */}
          {viewMode === "fields" && (
            <>
              {/* Search + Quick Presets Row */}
              <div className="shrink-0 flex flex-col gap-2.5 pt-1">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {/* Field Search Input */}
                  <div className="relative flex-1 max-w-sm">
                    <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={fieldSearch}
                      onChange={(e) => setFieldSearch(e.target.value)}
                      placeholder="Search fields (e.g. Wage, SSS, Flexible, Hire Date)..."
                      className="w-full h-8 pl-8 pr-7 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500/60 transition"
                    />
                    {fieldSearch && (
                      <button
                        type="button"
                        onClick={() => setFieldSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Clear search"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Preset Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 mr-0.5">
                      <Sparkles className="h-3 w-3 text-amber-500" />
                      Presets:
                    </span>
                    {EXPORT_PRESETS.map((preset) => {
                      const isActive = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset.id)}
                          title={preset.description}
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer",
                            isActive
                              ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-700 dark:text-cyan-300 shadow-2xs"
                              : "bg-background border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted hover:border-border"
                          )}
                        >
                          <CheckCheck
                            className={cn(
                              "h-3 w-3",
                              isActive ? "text-cyan-600 dark:text-cyan-400" : "text-muted-foreground/70"
                            )}
                          />
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Categorized Field Selector Grid */}
              <ScrollArea className="flex-1 min-h-0 pr-3 border border-border/70 rounded-xl bg-muted/15 p-3">
                {groupedColumns.size === 0 ? (
                  <div className="h-48 flex flex-col items-center justify-center text-center text-muted-foreground space-y-2">
                    <Search className="h-7 w-7 text-muted-foreground/40" />
                    <p className="text-sm font-semibold">No matching fields</p>
                    <p className="text-xs">
                      Try another keyword or{" "}
                      <button
                        type="button"
                        onClick={() => setFieldSearch("")}
                        className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium cursor-pointer"
                      >
                        clear your search
                      </button>
                      .
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {(
                      Array.from(groupedColumns.entries()) as [
                        ExportCategory,
                        typeof EXPORT_COLUMNS
                      ][]
                    ).map(([category, columns]) => {
                      const meta = CATEGORY_META[category];
                      const Icon = meta.icon;
                      const catIds = columns.map((c) => c.id);
                      const selectedCount = catIds.filter((id) =>
                        selectedColumnIds.includes(id)
                      ).length;
                      const allSelected = selectedCount === catIds.length;

                      return (
                        <div
                          key={category}
                          className="rounded-xl border border-border/70 bg-card p-3 space-y-2.5"
                        >
                          {/* Category Header */}
                          <div className="flex items-center justify-between pb-2 border-b border-border/50">
                            <div className="flex items-center gap-2">
                              <Icon className={cn("h-4 w-4", meta.color)} />
                              <span className="text-xs font-bold text-foreground">
                                {meta.label}
                              </span>
                              <Badge
                                variant="secondary"
                                className="text-[10px] px-1.5 py-0 h-4 font-mono"
                              >
                                {selectedCount}/{columns.length}
                              </Badge>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleCategory(category)}
                              className="text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline font-semibold cursor-pointer"
                            >
                              {allSelected ? "Deselect Group" : "Select Group"}
                            </button>
                          </div>

                          {/* Clean Readable Field Cards */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {columns.map((col) => {
                              const checked = selectedColumnIds.includes(col.id);
                              const orderIndex = selectedColumnIds.indexOf(col.id);

                              return (
                                <label
                                  key={col.id}
                                  className={cn(
                                    "flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-all border select-none",
                                    checked
                                      ? "bg-cyan-500/10 dark:bg-cyan-500/15 border-cyan-500/40 text-foreground font-semibold shadow-2xs"
                                      : "bg-background border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/60 hover:border-border"
                                  )}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() => toggleColumn(col.id)}
                                    />
                                    <span className="truncate" title={col.label}>
                                      {col.label}
                                    </span>
                                  </div>

                                  {checked && (
                                    <span
                                      className="px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 shrink-0"
                                      title={`Column #${orderIndex + 1} in export`}
                                    >
                                      #{orderIndex + 1}
                                    </span>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </>
          )}

          {/* STEP 2: ORDER & ALIGN */}
          {viewMode === "order" && (
            <>
              {/* Global Alignment Quick Bar */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-muted/30 border border-border/60 text-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span className="font-semibold text-foreground">Global Alignment:</span>
                  <span className="text-[11px] hidden sm:inline">
                    Apply to all columns or customize each row below
                  </span>
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setAllAlignments("smart")}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-border bg-card hover:bg-muted text-foreground transition cursor-pointer"
                    title="Smart Auto alignments (Numbers right, Codes/Status center, Text left)"
                  >
                    Smart Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllAlignments("left")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                  >
                    <AlignLeft className="h-3 w-3" />
                    <span>Left</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllAlignments("center")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                  >
                    <AlignCenter className="h-3 w-3" />
                    <span>Center</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllAlignments("right")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                  >
                    <AlignRight className="h-3 w-3" />
                    <span>Right</span>
                  </button>
                </div>
              </div>

              {/* Draggable Sequence List */}
              <ScrollArea className="flex-1 min-h-0 pr-3 border border-border/70 rounded-xl bg-muted/15 p-3">
                {selectedColumnIds.length === 0 ? (
                  <div className="h-52 flex flex-col items-center justify-center p-6 text-center text-muted-foreground space-y-2">
                    <ListOrdered className="h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm font-semibold">No columns selected</p>
                    <p className="text-xs max-w-xs">
                      Switch to &quot;1. Select Fields&quot; to choose which columns to include in your export.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1 pb-0.5">
                      <span className="flex items-center gap-1.5">
                        <GripVertical className="h-3.5 w-3.5 text-cyan-500" />
                        <span>Drag rows with the handle (⋮⋮) to reorder columns, or set alignment per column:</span>
                      </span>
                      <span>
                        <strong className="text-foreground">{selectedColumnIds.length}</strong> columns
                      </span>
                    </div>

                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEnd}
                    >
                      <SortableContext
                        items={selectedColumnIds}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-1.5">
                          {selectedColumnIds.map((colId, index) => {
                            const col = EXPORT_COLUMNS.find((c) => c.id === colId);
                            if (!col) return null;
                            const meta = CATEGORY_META[col.category];
                            const align = columnAlignments[col.id] || col.defaultAlignment;

                            return (
                              <SortableColumnRow
                                key={col.id}
                                id={col.id}
                                col={col}
                                index={index}
                                total={selectedColumnIds.length}
                                align={align}
                                meta={meta}
                                onAlignmentChange={setColumnAlignment}
                                onMoveTop={moveColumnToTop}
                                onMoveUp={moveColumnUp}
                                onMoveDown={moveColumnDown}
                                onMoveBottom={moveColumnToBottom}
                                onRemove={toggleColumn}
                              />
                            );
                          })}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </div>
                )}
              </ScrollArea>
            </>
          )}

          {/* STEP 3: LIVE OUTPUT PREVIEW */}
          {viewMode === "preview" && (
            <div className="flex-1 min-h-0 border border-border/70 rounded-xl bg-muted/10 overflow-hidden flex flex-col">
              {previewColumns.length === 0 || targetRecords.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-muted-foreground space-y-2">
                  <Eye className="h-8 w-8 text-muted-foreground/40" />
                  <p className="text-sm font-semibold">
                    {previewColumns.length === 0
                      ? "No columns selected to preview"
                      : "No employee records available"}
                  </p>
                  <p className="text-xs max-w-xs">
                    {previewColumns.length === 0
                      ? "Switch to \"1. Select Fields\" to pick at least one column for your export."
                      : "Adjust your active filters or switch scope to \"All\" to preview output."}
                  </p>
                </div>
              ) : (
                <>
                  {/* Preview Metadata Header */}
                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-border/60 bg-muted/30 text-[11px] text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="text-[10px] font-semibold uppercase tracking-wide bg-card text-foreground border-border"
                      >
                        {format === "excel"
                          ? "Excel (.xlsx)"
                          : format === "pdf"
                          ? `PDF (.pdf) • ${orientation}`
                          : "CSV (.csv)"}
                      </Badge>
                      <span>
                        Showing{" "}
                        <strong className="text-foreground">
                          {Math.min(previewLimit, targetRecords.length)}
                        </strong>{" "}
                        of <strong className="text-foreground">{targetRecords.length}</strong>{" "}
                        records •{" "}
                        <strong className="text-foreground">{previewColumns.length}</strong>{" "}
                        columns
                      </span>
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      Live column order &amp; alignment preview
                    </span>
                  </div>

                  {/* PDF Document Header Simulation */}
                  {format === "pdf" && (
                    <div className="shrink-0 px-4 py-2.5 bg-card border-b border-border/60 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          Intercompany Employee Masterlist Directory
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          Generated: {new Date().toLocaleDateString()} • Total Records:{" "}
                          {targetRecords.length} • Columns: {previewColumns.length}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className="text-[10px] capitalize bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
                      >
                        {orientation} A4
                      </Badge>
                    </div>
                  )}

                  {/* Full-Height Scrollable Table */}
                  <div className="flex-1 min-h-0 overflow-auto bg-card">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 z-10">
                        <tr
                          className={cn(
                            "border-b",
                            format === "pdf"
                              ? "bg-slate-800 text-slate-100 dark:bg-slate-700 border-slate-700"
                              : format === "excel"
                              ? "bg-emerald-600/15 text-emerald-950 dark:bg-emerald-950/70 dark:text-emerald-200 border-emerald-500/30"
                              : "bg-muted text-foreground border-border"
                          )}
                        >
                          {format === "excel" && (
                            <th className="px-2 py-2 text-center font-mono text-[10px] text-muted-foreground border-r border-border/60 w-9 select-none bg-muted/70">
                              #
                            </th>
                          )}
                          {previewColumns.map((col, idx) => {
                            const align = columnAlignments[col.id] || col.defaultAlignment;
                            const alignClass =
                              align === "center"
                                ? "text-center"
                                : align === "right"
                                ? "text-right"
                                : "text-left";
                            return (
                              <th
                                key={col.id}
                                className={cn(
                                  "px-3 py-2 font-bold whitespace-nowrap border-r last:border-r-0",
                                  format === "pdf"
                                    ? "border-slate-700/70"
                                    : "border-border/50",
                                  alignClass
                                )}
                              >
                                <span className="inline-flex items-center gap-1">
                                  <span className="opacity-60 text-[9px] font-mono">
                                    {idx + 1}.
                                  </span>
                                  <span>{col.label}</span>
                                </span>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {targetRecords.slice(0, previewLimit).map((rec, rowIdx) => (
                          <tr
                            key={rec.id}
                            className={cn(
                              "transition-colors hover:bg-muted/40",
                              rowIdx % 2 === 1 ? "bg-muted/20" : "bg-card"
                            )}
                          >
                            {format === "excel" && (
                              <td className="px-2 py-1.5 text-center font-mono text-[10px] text-muted-foreground border-r border-border/50 bg-muted/30 select-none">
                                {rowIdx + 2}
                              </td>
                            )}
                            {previewColumns.map((col) => {
                              const align = columnAlignments[col.id] || col.defaultAlignment;
                              const alignClass =
                                align === "center"
                                  ? "text-center"
                                  : align === "right"
                                  ? "text-right"
                                  : "text-left";
                              const val = col.formatValue(rec);
                              return (
                                <td
                                  key={col.id}
                                  className={cn(
                                    "px-3 py-1.5 whitespace-nowrap text-foreground/90 border-r border-border/40 last:border-r-0 max-w-[220px] truncate",
                                    format === "csv" && "font-mono text-[10.5px]",
                                    alignClass
                                  )}
                                  title={val}
                                >
                                  {val || "—"}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {targetRecords.length > previewLimit && (
                    <div className="shrink-0 px-3 py-1.5 text-center text-[10.5px] text-muted-foreground border-t border-border/60 bg-muted/25">
                      + {targetRecords.length - previewLimit} more employee records will be included in the downloaded file
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Clean Footer with Live Summary & Actions */}
        <DialogFooter className="shrink-0 px-5 py-3.5 border-t border-border/60 bg-muted/25 flex flex-wrap items-center justify-between sm:justify-between gap-2 w-full">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="bg-card text-foreground border-border font-semibold">
              {targetRecords.length} employees
            </Badge>
            <Badge variant="outline" className="bg-card text-foreground border-border font-semibold">
              {selectedColumnIds.length} columns
            </Badge>
            <span className="hidden sm:inline text-[11px] uppercase font-mono text-muted-foreground">
              • {format}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {viewMode !== "preview" && selectedColumnIds.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("preview")}
                className="gap-1.5 text-xs border-border text-foreground hover:bg-muted cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Preview</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isExporting}
              className="text-xs border-border cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleExecuteExport}
              disabled={selectedColumnIds.length === 0 || isExporting || targetRecords.length === 0}
              className="gap-2 text-xs bg-cyan-600 hover:bg-cyan-700 text-white dark:bg-cyan-600 dark:hover:bg-cyan-500 shadow-xs cursor-pointer font-semibold"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Generating {format.toUpperCase()}...</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {format.toUpperCase()}</span>
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
