"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Ban,
  Building2,
  CalendarClock,
  CheckCheck,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Phone,
  PhoneCall,
  User,
  UserPlus,
  Wallet,
} from "lucide-react";
import dynamic from "next/dynamic";
import { formatDistanceToNow } from "date-fns";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { formatDateLong, formatDateTime, isValidDate, titleCase, toISODate } from "@/lib/utils";

import type { CustomerProspect, ProspectStatus } from "../types";
import { normalizeProspectStatus } from "../utils/prospect-status";
import { formatSchedule, phtStamp, scheduleInstant } from "../utils/datetime";
import { ProspectStatusBadge } from "./ProspectStatusBadge";
import { ProbabilityBadge } from "./ProbabilityBadge";
import { DateTimePicker } from "./DateTimePicker";
import { useProspectWorkflow } from "../hooks/useProspectWorkflow";

// Leaflet touches `window` at import time; load it client-only.
const ProspectMap = dynamic(() => import("./ProspectMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-xl bg-muted" />,
});

/** Follow-up callout heading, reflecting whether the follow-up is still live. */
const FOLLOW_UP_HEADING: Record<ProspectStatus, string> = {
  pending: "Notes",
  contacted: "Notes",
  "follow-up": "Scheduled follow-up",
  converted: "Follow-up completed",
  dropped: "Follow-up cancelled",
};

type WorkflowAction = "contact" | "followUp" | "logOutcome" | "drop" | "convert" | "toCustomer";

type ProspectDetailsModalProps = {
  prospect: CustomerProspect | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salesmanName: string;
  storeTypeName: string;
  paymentTermName: string;
  /** Called after a successful mutation so the parent can refetch. */
  onChanged: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDateValue(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return isValidDate(d) ? formatDateLong(d) : value;
}

function formatDateTimeValue(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return isValidDate(d) ? formatDateTime(d) : value;
}

function text(value?: string | number | null): string {
  if (value === null || value === undefined) return "—";
  const s = String(value).trim();
  return s ? s : "—";
}

function toNum(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-[11px] font-medium tracking-wide uppercase text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-medium text-foreground" title={typeof value === "string" ? value : undefined}>
        {value}
      </dd>
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border/50 bg-card">
      <div className="flex items-center gap-2 border-b border-border/50 bg-muted/30 px-4 py-2">
        <Icon className="size-3.5 text-muted-foreground" />
        <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function ProspectDetailsModal({
  prospect,
  open,
  onOpenChange,
  salesmanName,
  storeTypeName,
  paymentTermName,
  onChanged,
}: ProspectDetailsModalProps) {
  const { isSubmitting, updateStatus, convertToCustomer } = useProspectWorkflow();
  const [action, setAction] = React.useState<WorkflowAction | null>(null);
  const [probabilityInput, setProbabilityInput] = React.useState("");
  const [remarks, setRemarks] = React.useState("");
  const [schedule, setSchedule] = React.useState<Date | undefined>(undefined);
  const bodyRef = React.useRef<HTMLDivElement | null>(null);

  // Reset the transient action state whenever the dialog opens or the record changes.
  React.useEffect(() => {
    setAction(null);
    setProbabilityInput("");
    setRemarks("");
    setSchedule(undefined);
  }, [open, prospect?.id]);

  // The marketing form lives at the top of the body; bring it into view when opened.
  React.useEffect(() => {
    if (action === "contact" && bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [action]);

  // "Now" captured after mount (keeps render pure) for the follow-up due hint.
  const [nowMs, setNowMs] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (open) setNowMs(Date.now());
  }, [open, prospect?.id]);

  if (!prospect) return null;

  const status: ProspectStatus = normalizeProspectStatus(prospect.prospect_status);
  const rawName = (prospect.customer_name ?? "").trim();
  const name = rawName ? titleCase(rawName) : "Unknown Customer";

  const imageUrl = prospect.customer_image
    ? `${process.env.NEXT_PUBLIC_API_BASE_URL}/assets/${prospect.customer_image}`
    : null;

  const coords = prospect.location?.coordinates;
  const fromGeo = Array.isArray(coords) && coords.length === 2;
  const lng = fromGeo ? toNum(coords?.[0]) : toNum(prospect.longitude);
  const lat = fromGeo ? toNum(coords?.[1]) : toNum(prospect.latitude);
  const coordLabel = lat !== null && lng !== null ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : "—";
  const mapsUrl = lat !== null && lng !== null ? `https://www.google.com/maps?q=${lat},${lng}` : null;

  // The stored value is a PH wall clock; the instant is only used for the
  // relative/overdue maths below.
  const scheduleDate = scheduleInstant(prospect.schedule);
  const scheduleRelative = scheduleDate
    ? formatDistanceToNow(scheduleDate, { addSuffix: true })
    : null;
  const scheduleOverdue = scheduleDate && nowMs !== null ? scheduleDate.getTime() < nowMs : false;
  // The follow-up is only "live" while the prospect has one scheduled. Rows that
  // predate the follow-up status keep it on "contacted", so both count.
  const scheduleActionable = status === "contacted" || status === "follow-up";
  // A prospect already sitting in follow-up with a date must close that cycle
  // before another schedule is created, so an outcome is never overwritten.
  const hasLiveFollowUp = scheduleActionable && Boolean(prospect.schedule);

  const canContact = status === "pending";
  const canFollowUp = scheduleActionable && !hasLiveFollowUp;
  const canLogOutcome = hasLiveFollowUp;
  const canDrop = status === "pending" || status === "contacted" || status === "follow-up";
  const canConvert = status === "contacted" || status === "follow-up";
  const canToCustomer = status === "converted" && prospect.customer_id == null;
  const hasFooterActions =
    canContact || canFollowUp || canLogOutcome || canDrop || canConvert || canToCustomer;

  const confirmLabel: Record<WorkflowAction, string> = {
    contact: "Save & Mark Contacted",
    followUp: "Save & Schedule Follow-up",
    logOutcome: "Log Outcome",
    drop: "Mark Dropped",
    convert: "Mark Converted",
    toCustomer: "Convert to Customer",
  };

  // Form actions take over the dialog body as a focused step, rather than
  // stacking a panel on top of the record.
  const isFormStep =
    action === "contact" || action === "followUp" || action === "logOutcome";

  const afterSuccess = () => {
    setAction(null);
    setProbabilityInput("");
    setRemarks("");
    setSchedule(undefined);
    onChanged();
    onOpenChange(false);
  };

  const handleSubmitAction = async () => {
    if (action === "logOutcome") {
      const num = Number(probabilityInput);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        toast.error("Invalid probability", { description: "Enter a value between 0 and 100." });
        return;
      }
      const outcome = remarks.trim();
      if (!outcome) {
        toast.error("Outcome required", {
          description: "Describe what happened in this follow-up before closing it.",
        });
        return;
      }
      // `customer_prospect` keeps one remarks column, so each closed attempt is
      // appended with its own PH timestamp instead of overwriting the previous
      // one. The schedule is cleared so the next cycle starts from Contacted.
      const previous = (prospect.remarks ?? "").trim();
      const entry = [
        phtStamp(),
        prospect.schedule
          ? `Follow-up (scheduled ${formatSchedule(prospect.schedule)})`
          : "Follow-up",
        `logged: ${outcome} · ${num}% probability`,
      ].join(" — ");
      const merged = previous ? `${previous}\n\n${entry}` : entry;
      const ok = await updateStatus(prospect.id, "contacted", {
        percentage: num,
        remarks: merged,
        schedule: null,
      });
      if (ok) afterSuccess();
      return;
    }
    if (action === "contact" || action === "followUp") {
      const num = Number(probabilityInput);
      if (!Number.isFinite(num) || num < 0 || num > 100) {
        toast.error("Invalid probability", { description: "Enter a value between 0 and 100." });
        return;
      }
      const scheduleValue = schedule
        ? `${toISODate(schedule)}T${String(schedule.getHours()).padStart(2, "0")}:${String(
            schedule.getMinutes()
          ).padStart(2, "0")}`
        : null;
      const ok = await updateStatus(
        prospect.id,
        action === "contact" ? "contacted" : "follow-up",
        {
          percentage: num,
          remarks: remarks.trim() || null,
          ...(action === "followUp" ? { schedule: scheduleValue } : {}),
        }
      );
      if (ok) afterSuccess();
      return;
    }
    if (action === "drop" && (await updateStatus(prospect.id, "dropped"))) afterSuccess();
    if (action === "convert" && (await convertToCustomer(prospect.id))) afterSuccess();
    if (action === "toCustomer" && (await convertToCustomer(prospect.id))) afterSuccess();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`flex max-h-[90vh] w-[95vw] flex-col gap-0 overflow-hidden p-0 ${
          isFormStep ? "sm:max-w-[820px]" : "sm:max-w-[1000px]"
        }`}
      >
        <DialogHeader className="shrink-0 border-b px-6 py-5 text-left">
          <div className="flex items-start gap-4 pr-6">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border bg-muted text-sm font-bold text-muted-foreground select-none">
              {getInitials(name)}
            </span>

            <div className="min-w-0 flex-1 space-y-2">
              <DialogTitle className="truncate text-lg leading-tight">
                {isFormStep
                  ? action === "contact"
                    ? "Mark as contacted"
                    : action === "followUp"
                      ? "Schedule follow-up"
                      : "Log follow-up outcome"
                  : name}
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-2">
                {isFormStep ? (
                  <>
                    <span className="text-xs text-muted-foreground">{name}</span>
                    <ProspectStatusBadge status={status} />
                  </>
                ) : (
                  <>
                    <ProspectStatusBadge status={status} />
                    <span className="text-xs text-muted-foreground">{text(prospect.customer_code)}</span>
                    <span aria-hidden className="text-muted-foreground">
                      ·
                    </span>
                    <span className="text-xs text-muted-foreground">{text(prospect.type)}</span>
                  </>
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {isFormStep ? (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="prospect-probability" className="text-xs font-medium text-muted-foreground">
                    Probability (%) <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="prospect-probability"
                    type="number"
                    min={0}
                    max={100}
                    inputMode="numeric"
                    placeholder="0–100"
                    value={probabilityInput}
                    onChange={(event) => setProbabilityInput(event.target.value)}
                    autoFocus
                  />
                  <p className="text-xs text-muted-foreground">
                    How likely is this prospect to convert?
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prospect-remarks" className="text-xs font-medium text-muted-foreground">
                    {action === "logOutcome" ? (
                      <>
                        Outcome <span className="text-destructive">*</span>
                      </>
                    ) : (
                      "Remarks"
                    )}
                  </Label>
                  <Textarea
                    id="prospect-remarks"
                    rows={3}
                    placeholder={
                      action === "contact"
                        ? "Notes from the contact…"
                        : action === "followUp"
                          ? "Notes for the follow-up…"
                          : "What happened? (e.g. owner rescheduled, asked for price list)"
                    }
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value)}
                    className="min-h-[80px] resize-none"
                  />
                  {action === "logOutcome" && (
                    <p className="text-xs text-muted-foreground">
                      Closes the scheduled follow-up and returns the prospect to Contacted, where a
                      new follow-up can be scheduled.
                    </p>
                  )}
                </div>
              </div>
              {action === "followUp" && (
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-muted-foreground">Schedule</Label>
                  <DateTimePicker value={schedule} onChange={setSchedule} />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
            {/* Photo and pinned location share one row — stacking them pushed the
                field sections off screen. */}
            <div className="grid gap-4 sm:grid-cols-2">
              {imageUrl ? (
                <a
                  href={imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open full size"
                  className="block h-40 overflow-hidden rounded-xl border bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageUrl} alt={name} className="size-full object-cover" />
                </a>
              ) : (
                <div className="flex h-40 items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 text-center text-sm text-muted-foreground">
                  No store image available
                </div>
              )}

              <div className="space-y-2">
                {lat !== null && lng !== null ? (
                  <div className="h-40 w-full overflow-hidden rounded-xl border">
                    <ProspectMap
                      latitude={lat}
                      longitude={lng}
                      label={name}
                      className="overscroll-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-40 items-center justify-center rounded-xl border border-dashed bg-muted/20 px-4 text-center text-sm text-muted-foreground">
                    No pinned location for this prospect
                  </div>
                )}

                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <MapPin className="size-3.5" />
                    Open in Google Maps
                    <ExternalLink className="size-3 opacity-70" />
                  </a>
                )}
              </div>
            </div>

            {(prospect.schedule || prospect.remarks) && (
              <section
                className={
                  scheduleActionable
                    ? "rounded-xl border border-primary/25 bg-primary/5 p-4"
                    : "rounded-xl border border-border bg-muted/20 p-4"
                }
              >
                <div className="flex items-center gap-2">
                  <CalendarClock
                    className={
                      scheduleActionable ? "size-4 text-primary" : "size-4 text-muted-foreground"
                    }
                  />
                  <h3 className="text-sm font-semibold text-foreground">
                    {FOLLOW_UP_HEADING[status]}
                  </h3>
                </div>
                <dl className="mt-3 space-y-2.5">
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
                    <dt className="w-24 shrink-0 text-[11px] font-medium tracking-wide uppercase text-muted-foreground">
                      Schedule
                    </dt>
                    <dd className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">
                        {formatSchedule(prospect.schedule)}
                      </span>
                      {scheduleRelative && (
                        <span
                          className={
                            scheduleActionable && scheduleOverdue
                              ? "block text-xs text-destructive"
                              : "block text-xs text-muted-foreground"
                          }
                        >
                          {scheduleRelative}
                        </span>
                      )}
                    </dd>
                  </div>
                  {prospect.remarks && (
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
                      <dt className="w-24 shrink-0 text-[11px] font-medium tracking-wide uppercase text-muted-foreground">
                        Remarks
                      </dt>
                      <dd className="min-w-0 text-sm break-words whitespace-pre-wrap text-foreground/80">
                        {prospect.remarks}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {/* Each group is its own panel so a record reads as four small
                blocks rather than one long field list. */}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <Section title="Prospect" icon={User}>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                <Field label="Customer Code" value={text(prospect.customer_code)} />
                <Field label="Type" value={text(prospect.type)} />
                <Field label="Probability" value={<ProbabilityBadge value={prospect.percentage} />} />
                <Field label="Store Type" value={text(storeTypeName)} />
                <Field label="Prospect Date" value={formatDateValue(prospect.prospect_date)} />
                <Field label="Date Entered" value={formatDateTimeValue(prospect.date_entered)} />
              </dl>
            </Section>

            <Section title="Store" icon={Building2}>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                <Field label="Store Name" value={text(prospect.store_name)} />
                <Field label="Store Signage" value={text(prospect.store_signage)} />
                <Field label="Price Type" value={text(prospect.price_type)} />
                <Field label="Salesman" value={text(salesmanName)} />
              </dl>
            </Section>

            <Section title="Contact" icon={Phone}>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                <Field label="Contact Number" value={text(prospect.contact_number)} />
                <Field label="Telephone" value={text(prospect.tel_number)} />
                <Field label="Email" value={text(prospect.customer_email)} />
              </dl>
            </Section>

            <Section title="Financial" icon={Wallet}>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                <Field label="Payment Term" value={text(paymentTermName)} />
                <Field label="Customer TIN" value={text(prospect.customer_tin)} />
                <Field label="Bank Details" value={text(prospect.bank_details)} />
              </dl>
            </Section>

            <Section title="Location" icon={MapPin}>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                <Field label="Barangay" value={text(prospect.brgy)} />
                <Field label="City / Municipality" value={text(prospect.city)} />
                <Field label="Province" value={text(prospect.province)} />
                <Field label="Coordinates" value={coordLabel} />
              </dl>
            </Section>

            {prospect.otherDetails && (
              <Section title="Other Details" icon={FileText}>
                <p className="text-sm whitespace-pre-wrap break-words text-foreground/80">
                  {prospect.otherDetails}
                </p>
              </Section>
            )}
              </div>
            </div>
          )}
        </div>

        {(hasFooterActions || action !== null) && (
        <DialogFooter className="shrink-0 gap-2 border-t bg-muted/20 px-6 py-4 sm:justify-end">
          {action === null && (
            <>
              {canDrop && (
                <Button
                  variant="outline"
                  onClick={() => setAction("drop")}
                  disabled={isSubmitting}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Ban className="size-4" />
                  Mark Dropped
                </Button>
              )}
              {canContact && (
                <Button variant="outline" onClick={() => setAction("contact")} disabled={isSubmitting}>
                  <PhoneCall className="size-4" />
                  Mark Contacted
                </Button>
              )}
              {canFollowUp && (
                <Button variant="outline" onClick={() => setAction("followUp")} disabled={isSubmitting}>
                  <CalendarClock className="size-4" />
                  Follow-up
                </Button>
              )}
              {canLogOutcome && (
                <Button variant="outline" onClick={() => setAction("logOutcome")} disabled={isSubmitting}>
                  <CheckCheck className="size-4" />
                  Log Follow-up Outcome
                </Button>
              )}
              {canConvert && (
                <Button onClick={() => setAction("convert")} disabled={isSubmitting}>
                  <CheckCheck className="size-4" />
                  Mark Converted
                </Button>
              )}
              {canToCustomer && (
                <Button onClick={() => setAction("toCustomer")} disabled={isSubmitting}>
                  <UserPlus className="size-4" />
                  Convert to Customer
                </Button>
              )}
              {status === "dropped" && (
                <p className="text-sm text-muted-foreground">
                  This prospect was dropped. No further actions.
                </p>
              )}
            </>
          )}

          {isFormStep && (
            <>
              <Button variant="outline" onClick={() => setAction(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmitAction}
                disabled={
                  isSubmitting ||
                  probabilityInput.trim() === "" ||
                  (action === "followUp" && !schedule) ||
                  (action === "logOutcome" && remarks.trim() === "")
                }
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Working…
                  </>
                ) : (
                  confirmLabel[action]
                )}
              </Button>
            </>
          )}

          {(action === "drop" || action === "convert" || action === "toCustomer") && (
            <div className="w-full space-y-3">
              <p className="text-sm text-foreground">
                {action === "drop" && "Drop this prospect? This cannot be undone."}
                {action === "convert" &&
                  "Convert this prospect? A customer record will be created and linked."}
                {action === "toCustomer" &&
                  "Create the missing customer record for this converted prospect?"}
              </p>
              <Separator />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setAction(null)} disabled={isSubmitting}>
                  Cancel
                </Button>
                <Button
                  variant={action === "drop" ? "destructive" : "default"}
                  onClick={handleSubmitAction}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Working…
                    </>
                  ) : (
                    confirmLabel[action]
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
