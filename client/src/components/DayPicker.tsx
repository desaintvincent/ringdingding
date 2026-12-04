import { useEffect, useMemo, useState } from "react";
import { formatDayTitle, formatLocalDay, parseLocalDay } from "../format";
import type { RecordingDay } from "../types";
import { MonthCalendar } from "./MonthCalendar";

interface DayPickerProps {
  days: RecordingDay[];
  selectedDate: string;
  onSelect: (date: string) => void;
}

const sparklineLength = 14;

const navButtonClass =
  "rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-300 hover:border-sky-400 disabled:opacity-40 disabled:hover:border-slate-700";

function shiftDay(date: string, offset: number): string {
  const shifted = parseLocalDay(date);
  shifted.setDate(shifted.getDate() + offset);
  return formatLocalDay(shifted);
}

function formatEventCount(count: number): string {
  return `${count} ${count === 1 ? "event" : "events"}`;
}

export function DayPicker({ days, selectedDate, onSelect }: DayPickerProps) {
  const [open, setOpen] = useState(false);
  const today = formatLocalDay(new Date());

  const counts = useMemo(() => new Map(days.map((day) => [day.date, day.count])), [days]);
  const datesAscending = useMemo(() => days.map((day) => day.date).sort(), [days]);

  const previousDate = [...datesAscending].reverse().find((date) => date < selectedDate);
  const nextDate = datesAscending.find((date) => date > selectedDate);

  const sparklineDates = Array.from({ length: sparklineLength }, (_, index) =>
    shiftDay(today, index - (sparklineLength - 1))
  );
  const sparklineMax = Math.max(1, ...sparklineDates.map((date) => counts.get(date) ?? 0));

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const selectFromCalendar = (date: string) => {
    onSelect(date);
    setOpen(false);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!previousDate}
          onClick={() => previousDate && onSelect(previousDate)}
          className={navButtonClass}
        >
          ‹
        </button>
        <div className="text-base font-semibold">
          {formatDayTitle(selectedDate)}
          <span className="ml-2 text-sm font-normal text-sky-300">
            {formatEventCount(counts.get(selectedDate) ?? 0)}
          </span>
        </div>
        <button
          type="button"
          disabled={!nextDate}
          onClick={() => nextDate && onSelect(nextDate)}
          className={navButtonClass}
        >
          ›
        </button>
        <div className="relative ml-auto">
          <button type="button" onClick={() => setOpen(!open)} className={navButtonClass}>
            📅 {open ? "Fermer" : "Calendrier"}
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-10 max-sm:bg-slate-950/75" onClick={() => setOpen(false)} />
              <div className="absolute right-0 top-11 z-20 w-80 rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl max-sm:fixed max-sm:left-1/2 max-sm:top-1/2 max-sm:w-[min(340px,92vw)] max-sm:-translate-x-1/2 max-sm:-translate-y-1/2">
                <MonthCalendar
                  selectedDate={selectedDate}
                  today={today}
                  counts={counts}
                  onSelect={selectFromCalendar}
                />
              </div>
            </>
          )}
        </div>
      </div>
      <div>
        <div className="flex h-12 items-end gap-1">
          {sparklineDates.map((date) => {
            const count = counts.get(date) ?? 0;
            const height = Math.max((count / sparklineMax) * 100, 6);
            return (
              <button
                key={date}
                type="button"
                title={`${date}: ${count}`}
                onClick={() => onSelect(date)}
                style={{ height: `${height}%` }}
                className={`flex-1 rounded-t ${
                  date === selectedDate ? "bg-sky-400" : "bg-sky-900 hover:bg-sky-600"
                }`}
              />
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-500">
          <span>il y a 14 j</span>
          <span>aujourd&apos;hui</span>
        </div>
      </div>
    </section>
  );
}
