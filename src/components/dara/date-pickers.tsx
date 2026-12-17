"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { DismissableLayerBranch } from "@radix-ui/react-dismissable-layer";
import { useFocusScopeBranch } from "@radix-ui/react-focus-scope";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatJalaliYear } from "@/lib/format/dates";
import {
  addIsoDays,
  formatIsoDateJalali,
  getIsoDateWeekday,
  getJalaliMonthLength,
  isIsoDateWithinBounds,
  getJalaliMonthName,
  getJalaliRangePreset,
  isoToJalaliParts,
  jalaliToIsoDate,
  type IsoDateRange,
  type JalaliRangePreset,
} from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";
import { cn } from "@/lib/utils";

const presets: Array<{ value: JalaliRangePreset; label: string }> = [
  { value: "today", label: "امروز" },
  { value: "last-7-days", label: "۷ روز اخیر" },
  { value: "this-month", label: "این ماه" },
  { value: "previous-month", label: "ماه گذشته" },
  { value: "last-3-months", label: "۳ ماه اخیر" },
  { value: "this-year", label: "امسال" },
];
const weekdayLabels = [
  ["ش", "شنبه"],
  ["ی", "یکشنبه"],
  ["د", "دوشنبه"],
  ["س", "سه‌شنبه"],
  ["چ", "چهارشنبه"],
  ["پ", "پنجشنبه"],
  ["ج", "جمعه"],
] as const;
const faNumberFormatter = new Intl.NumberFormat("fa-IR", {
  useGrouping: false,
});

// Keeps only validated ISO date-only values from untrusted form state.
function normalizeIsoDate(value: unknown): string | undefined {
  return typeof value === "string" && isIsoDateWithinBounds(value)
    ? value
    : undefined;
}

// Drops invalid or missing range endpoints before they reach date formatters.
function normalizeIsoDateRange(value: unknown): IsoDateRange {
  if (!value || typeof value !== "object") return {};
  const range = value as Partial<IsoDateRange>;
  return {
    from: normalizeIsoDate(range.from),
    to: normalizeIsoDate(range.to),
  };
}

function shiftMonth(year: number, month: number, amount: number) {
  const index = year * 12 + month - 1 + amount;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

function useIsMobile(breakpoint: 768 | 1024) {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return mobile;
}

function PickerFrame({
  open,
  onOpenChange,
  mobile,
  wide = false,
  title,
  contentId,
  children,
  trigger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mobile: boolean;
  wide?: boolean;
  title: string;
  contentId: string;
  children: React.ReactNode;
  trigger: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [panelNode, setPanelNode] = useState<HTMLDivElement | null>(null);
  const setPanelRef = useCallback((node: HTMLDivElement | null) => {
    setPanelNode(node);
  }, []);
  useFocusScopeBranch(panelNode);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!open || mobile) return;
    const placePanel = () => {
      const bounds = rootRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const width = Math.min(wide ? 704 : 352, window.innerWidth - 32);
      const height = Math.min(window.innerHeight * 0.8, 544);
      const below = bounds.bottom + 8;
      const top =
        below + height <= window.innerHeight - 8
          ? below
          : Math.max(8, bounds.top - height - 8);
      const left = Math.max(
        16,
        Math.min(bounds.right - width, window.innerWidth - width - 16),
      );
      setPosition({ top, left });
    };
    placePanel();
    window.addEventListener("resize", placePanel);
    window.addEventListener("scroll", placePanel, true);
    return () => {
      window.removeEventListener("resize", placePanel);
      window.removeEventListener("scroll", placePanel, true);
    };
  }, [mobile, open, wide]);

  useEffect(() => {
    if (!open || mobile) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !panelNode?.contains(target)) {
        onOpenChange(false);
      }
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [mobile, onOpenChange, open, panelNode]);

  return (
    <div ref={rootRef} className="relative min-w-0">
      {trigger}
      {open && mobile && (
        <Sheet open onOpenChange={onOpenChange}>
          <SheetContent
            id={contentId}
            side="bottom"
            dir="rtl"
            className="max-h-[min(88dvh,44rem)] gap-3 overflow-y-auto px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
          >
            <SheetHeader>
              <SheetTitle>{title}</SheetTitle>
              <SheetDescription>
                تاریخ را از تقویم شمسی انتخاب کنید.
              </SheetDescription>
            </SheetHeader>
            {children}
          </SheetContent>
        </Sheet>
      )}
      {open &&
        !mobile &&
        position &&
        createPortal(
          <DismissableLayerBranch
            ref={setPanelRef}
            id={contentId}
            role="dialog"
            aria-label={title}
            aria-modal="false"
            data-date-picker-panel="true"
            dir="rtl"
            style={{
              top: position.top,
              left: position.left,
              pointerEvents: "auto",
            }}
            className={cn(
              "border-border bg-popover text-popover-foreground fixed z-50 max-h-[min(80dvh,34rem)] overflow-y-auto rounded-2xl border p-3 shadow-xl",
              wide
                ? "w-[min(44rem,calc(100vw-2rem))]"
                : "w-[min(22rem,calc(100vw-2rem))]",
            )}
          >
            {children}
          </DismissableLayerBranch>,
          document.body,
        )}
    </div>
  );
}

function CalendarPanel({
  initialIso,
  selected,
  range,
  min,
  max,
  onSelect,
  onClose,
  clearable = false,
  onClear,
}: {
  initialIso: string;
  selected?: string;
  range?: IsoDateRange;
  min?: string;
  max?: string;
  onSelect: (iso: string) => void;
  onClose: () => void;
  clearable?: boolean;
  onClear?: () => void;
}) {
  const safeSelected = normalizeIsoDate(selected);
  const safeRange = normalizeIsoDateRange(range);
  const safeMin = normalizeIsoDate(min);
  const safeMax = normalizeIsoDate(max);
  const requestedDate =
    safeSelected ??
    safeRange.from ??
    normalizeIsoDate(initialIso) ??
    getTodayIso();
  const initialActiveIso =
    safeMin && requestedDate < safeMin
      ? safeMin
      : safeMax && requestedDate > safeMax
        ? safeMax
        : requestedDate;
  const initial = isoToJalaliParts(initialActiveIso);
  const [view, setView] = useState({
    year: initial.year,
    month: initial.month,
  });
  const [activeIso, setActiveIso] = useState(initialActiveIso);
  const [quickView, setQuickView] = useState<"month" | "year" | null>(null);
  const activeDayRef = useRef<HTMLButtonElement>(null);
  const today = getTodayIso();
  const daysCount = getJalaliMonthLength(view.year, view.month);
  const firstIso = jalaliToIsoDate({ ...view, day: 1 });
  const leadingBlankDays = (getIsoDateWeekday(firstIso) + 1) % 7;
  const gridCount = Math.ceil((leadingBlankDays + daysCount) / 7) * 7;
  const gridDays = useMemo(
    () =>
      Array.from({ length: gridCount }, (_, index) => {
        const day = index - leadingBlankDays + 1;
        return day < 1 || day > daysCount
          ? undefined
          : jalaliToIsoDate({ ...view, day });
      }),
    [daysCount, gridCount, leadingBlankDays, view],
  );

  useEffect(() => {
    activeDayRef.current?.focus();
  }, [activeIso]);

  const moveMonth = (amount: number) => {
    setView((current) => shiftMonth(current.year, current.month, amount));
  };
  const onCalendarKeyDown = (event: React.KeyboardEvent) => {
    const offsets: Record<string, number> = {
      ArrowLeft: 1,
      ArrowRight: -1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const offset = offsets[event.key];
    if (offset) {
      event.preventDefault();
      const nextIso = addIsoDays(activeIso, offset);
      if (disabledDay(nextIso)) return;
      const next = isoToJalaliParts(nextIso);
      setActiveIso(nextIso);
      setView({ year: next.year, month: next.month });
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };
  const disabledDay = (iso: string) =>
    !isIsoDateWithinBounds(iso, safeMin, safeMax);
  const selectDay = (iso: string) => {
    if (!disabledDay(iso)) onSelect(iso);
  };
  const activeYearStart = Math.max(1, view.year - 50);
  const yearChoices = Array.from(
    { length: 101 },
    (_, index) => activeYearStart + index,
  );

  return (
    <div onKeyDown={onCalendarKeyDown}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10"
          aria-label="ماه قبل"
          onClick={() => moveMonth(-1)}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-h-10 gap-1 px-2 font-semibold"
          aria-label="انتخاب ماه یا سال"
          aria-expanded={quickView !== null}
          onClick={() => setQuickView((current) => (current ? null : "month"))}
        >
          {getJalaliMonthName(view.month)} {formatJalaliYear(view.year)}
          <ChevronsUpDown className="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-10"
          aria-label="ماه بعد"
          onClick={() => moveMonth(1)}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Button>
      </div>

      {quickView ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">
              {quickView === "month" ? "انتخاب ماه" : "انتخاب سال"}
            </p>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuickView("month")}
              >
                ماه‌ها
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setQuickView("year")}
              >
                سال‌ها
              </Button>
            </div>
          </div>
          {quickView === "month" ? (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 12 }, (_, index) => index + 1).map(
                (month) => (
                  <Button
                    type="button"
                    variant={month === view.month ? "default" : "outline"}
                    className="min-h-11"
                    key={month}
                    onClick={() => {
                      setView((current) => ({ ...current, month }));
                      setQuickView("year");
                    }}
                  >
                    {getJalaliMonthName(month)}
                  </Button>
                ),
              )}
            </div>
          ) : (
            <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto p-1">
              {yearChoices.map((year) => (
                <Button
                  type="button"
                  variant={year === view.year ? "default" : "outline"}
                  className="min-h-11"
                  key={year}
                  onClick={() => {
                    setView((current) => ({ ...current, year }));
                    setQuickView(null);
                  }}
                >
                  {formatJalaliYear(year)}
                </Button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <div
            role="grid"
            aria-label={`${getJalaliMonthName(view.month)} ${formatJalaliYear(view.year)}`}
            className="space-y-1"
          >
            <div role="row" className="grid grid-cols-7 text-center">
              {weekdayLabels.map(([short, full]) => (
                <span
                  key={short}
                  role="columnheader"
                  className={cn(
                    "text-muted-foreground grid h-9 place-items-center text-xs font-medium",
                    short === "ج" && "text-danger",
                  )}
                  aria-label={full}
                >
                  {short}
                </span>
              ))}
            </div>
            {Array.from({ length: gridDays.length / 7 }, (_, weekIndex) => (
              <div key={weekIndex} role="row" className="grid grid-cols-7">
                {gridDays
                  .slice(weekIndex * 7, weekIndex * 7 + 7)
                  .map((iso, dayIndex) => {
                    if (!iso)
                      return (
                        <span
                          key={`blank-${weekIndex}-${dayIndex}`}
                          role="gridcell"
                          aria-disabled="true"
                          className="size-10"
                        />
                      );
                    const day = isoToJalaliParts(iso).day;
                    const isSelected =
                      safeSelected === iso ||
                      safeRange.from === iso ||
                      safeRange.to === iso;
                    const isBetween = Boolean(
                      safeRange.from &&
                      safeRange.to &&
                      iso > safeRange.from &&
                      iso < safeRange.to,
                    );
                    const isFriday = getIsoDateWeekday(iso) === 5;
                    const unavailable = disabledDay(iso);
                    return (
                      <button
                        key={iso}
                        ref={iso === activeIso ? activeDayRef : undefined}
                        type="button"
                        role="gridcell"
                        aria-label={formatIsoDateJalali(iso, true)}
                        aria-selected={isSelected}
                        aria-current={iso === today ? "date" : undefined}
                        disabled={unavailable}
                        tabIndex={iso === activeIso ? 0 : -1}
                        onFocus={() => setActiveIso(iso)}
                        onClick={() => selectDay(iso)}
                        className={cn(
                          "focus-visible:ring-ring mx-auto grid size-10 place-items-center rounded-full text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                          isSelected &&
                            "bg-primary text-primary-foreground font-bold",
                          isBetween &&
                            !isSelected &&
                            "bg-primary/15 text-foreground",
                          !isSelected && !isBetween && "hover:bg-muted",
                          isFriday && !isSelected && "text-danger",
                          iso === today &&
                            !isSelected &&
                            "ring-primary font-semibold ring-1",
                          unavailable && "cursor-not-allowed opacity-35",
                        )}
                      >
                        {faNumberFormatter.format(day)}
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="border-border mt-3 flex items-center justify-between gap-2 border-t pt-3">
        <Button
          type="button"
          variant="ghost"
          className="min-h-10"
          disabled={disabledDay(today)}
          onClick={() => selectDay(today)}
        >
          امروز
        </Button>
        {clearable && onClear && (
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground min-h-10"
            onClick={onClear}
          >
            پاک کردن
          </Button>
        )}
      </div>
    </div>
  );
}

function DateTrigger({
  id,
  value,
  displayValue,
  placeholder,
  label,
  ariaLabel,
  controlsId,
  error,
  disabled,
  open,
  onClick,
  clear,
}: {
  id?: string;
  value?: string;
  displayValue?: string;
  placeholder: string;
  label?: string;
  ariaLabel?: string;
  controlsId?: string;
  error?: string | boolean;
  disabled?: boolean;
  open: boolean;
  onClick: () => void;
  clear?: () => void;
}) {
  const errorId = useId();
  const safeValue = normalizeIsoDate(value);
  const visibleValue =
    displayValue ?? (safeValue ? formatIsoDateJalali(safeValue) : placeholder);
  const baseLabel = ariaLabel ?? label;
  const accessibleName =
    baseLabel && baseLabel !== visibleValue
      ? `${baseLabel}: ${visibleValue}`
      : visibleValue;
  return (
    <div className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={accessibleName}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={controlsId}
        aria-describedby={error ? errorId : undefined}
        onClick={onClick}
        className={cn(
          "border-border bg-background text-foreground focus-visible:ring-ring/40 flex h-auto min-h-11 w-full min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-start shadow-sm outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
          clear && safeValue && "pe-12",
          error && "border-danger focus-visible:ring-danger/30",
        )}
      >
        <CalendarDays
          className="text-muted-foreground size-4 shrink-0"
          aria-hidden="true"
        />
        <span
          className={cn(
            "min-w-0 flex-1",
            !safeValue && !displayValue && "text-muted-foreground",
          )}
        >
          {visibleValue}
        </span>
      </button>
      {clear && safeValue && !disabled && (
        <button
          type="button"
          aria-label="پاک کردن تاریخ"
          onClick={clear}
          className="text-muted-foreground hover:bg-muted focus-visible:ring-ring absolute end-1 top-1 grid size-9 place-items-center rounded-md focus-visible:ring-2 focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
      {error && typeof error === "string" && (
        <span
          id={errorId}
          className="text-danger text-caption mt-1 block"
          role="alert"
        >
          {error}
        </span>
      )}
    </div>
  );
}

export type JalaliDatePickerProps = {
  id?: string;
  value?: string | null;
  onChange: (value?: string) => void;
  min?: string | null;
  max?: string | null;
  disabled?: boolean;
  placeholder?: string;
  error?: string | boolean;
  label?: string;
  ariaLabel?: string;
  optional?: boolean;
};

// Lets a user pick a Jalali date while keeping an ISO Gregorian form value.
export function JalaliDatePicker({
  id,
  value,
  onChange,
  min,
  max,
  disabled,
  placeholder = "انتخاب تاریخ",
  error,
  label,
  ariaLabel,
  optional = false,
}: JalaliDatePickerProps) {
  const [open, setOpen] = useState(false);
  const mobile = useIsMobile(768);
  const calendarId = useId();
  const safeValue = normalizeIsoDate(value);
  const safeMin = normalizeIsoDate(min);
  const safeMax = normalizeIsoDate(max);
  const initialIso = safeValue ?? safeMin ?? safeMax ?? getTodayIso();
  const trigger = (
    <DateTrigger
      id={id}
      controlsId={calendarId}
      value={safeValue}
      placeholder={placeholder}
      label={label}
      ariaLabel={ariaLabel}
      error={error}
      disabled={disabled}
      open={open}
      onClick={() => setOpen(true)}
      clear={optional ? () => onChange(undefined) : undefined}
    />
  );
  return (
    <PickerFrame
      open={open}
      onOpenChange={setOpen}
      mobile={mobile}
      title={label ?? ariaLabel ?? "انتخاب تاریخ"}
      contentId={calendarId}
      trigger={trigger}
    >
      <CalendarPanel
        initialIso={initialIso}
        selected={safeValue}
        min={safeMin}
        max={safeMax}
        clearable={optional}
        onClear={() => {
          onChange(undefined);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
        onSelect={(iso) => {
          onChange(iso);
          setOpen(false);
        }}
      />
    </PickerFrame>
  );
}

export type JalaliDateRangePickerProps = {
  id?: string;
  value?: IsoDateRange | null;
  onChange: (value: IsoDateRange) => void;
  disabled?: boolean;
  error?: string | boolean;
  label?: string;
  ariaLabel?: string;
};

// Provides Jalali range selection and common report/filter presets.
export function JalaliDateRangePicker({
  id,
  value,
  onChange,
  disabled,
  error,
  label = "بازهٔ تاریخ",
  ariaLabel,
}: JalaliDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<IsoDateRange>({});
  const mobile = useIsMobile(1024);
  const calendarId = useId();
  const safeValue = normalizeIsoDateRange(value);
  const initialIso = safeValue.from ?? safeValue.to ?? getTodayIso();
  const display =
    safeValue.from && safeValue.to
      ? `از ${formatIsoDateJalali(safeValue.from)} تا ${formatIsoDateJalali(safeValue.to)}`
      : safeValue.from
        ? `از ${formatIsoDateJalali(safeValue.from)}`
        : safeValue.to
          ? `تا ${formatIsoDateJalali(safeValue.to)}`
          : "انتخاب بازهٔ تاریخ";
  const handleSelect = (iso: string) => {
    const next =
      !draft.from || draft.to || iso < draft.from
        ? { from: iso, to: undefined }
        : { from: draft.from, to: iso };
    setDraft(next);
    if (next.from && next.to) {
      onChange(next);
      setOpen(false);
    }
  };
  const applyPreset = (preset: JalaliRangePreset) => {
    const next = getJalaliRangePreset(preset);
    onChange(next);
    setDraft(next);
    setOpen(false);
  };
  const clear = () => {
    onChange({ from: undefined, to: undefined });
    setDraft({});
    setOpen(false);
  };

  return (
    <PickerFrame
      open={open}
      onOpenChange={setOpen}
      mobile={mobile}
      wide
      title={label}
      contentId={calendarId}
      trigger={
        <DateTrigger
          id={id}
          controlsId={calendarId}
          displayValue={safeValue.from || safeValue.to ? display : undefined}
          placeholder="انتخاب بازهٔ تاریخ"
          label={label}
          ariaLabel={ariaLabel ?? label}
          error={error}
          disabled={disabled}
          open={open}
          onClick={() => {
            setDraft(safeValue);
            setOpen(true);
          }}
        />
      }
    >
      <div className="grid gap-4 md:grid-cols-[minmax(19rem,1fr)_9rem]">
        <aside aria-label="بازه‌های آماده" className="space-y-1">
          <p className="mb-2 text-sm font-semibold">بازه‌های آماده</p>
          {presets.map((preset) => (
            <Button
              key={preset.value}
              type="button"
              variant="ghost"
              className="min-h-10 w-full justify-start px-2"
              onClick={() => applyPreset(preset.value)}
            >
              {preset.label}
            </Button>
          ))}
        </aside>
        <CalendarPanel
          initialIso={initialIso}
          range={draft}
          onClose={() => setOpen(false)}
          onSelect={handleSelect}
        />
      </div>
      {draft.from && (
        <p className="text-caption text-muted-foreground mt-3">
          {draft.to
            ? `از ${formatIsoDateJalali(draft.from)} تا ${formatIsoDateJalali(draft.to)}`
            : `شروع بازه: ${formatIsoDateJalali(draft.from)}؛ تاریخ پایان را انتخاب کنید`}
        </p>
      )}
      <div className="border-border mt-3 flex justify-end border-t pt-3">
        <Button
          type="button"
          variant="outline"
          className="min-h-10"
          onClick={clear}
        >
          پاک کردن فیلتر
        </Button>
      </div>
    </PickerFrame>
  );
}
