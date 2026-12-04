import { useState } from "react";
import { formatLocalDay, formatMonthTitle, heatLevel, parseLocalDay } from "../format";

interface MonthCalendarProps {
  selectedDate: string;
  today: string;
  counts: Map<string, number>;
  onSelect: (date: string) => void;
}

const weekdayLabels = ["L", "M", "M", "J", "V", "S", "D"];

const heatClasses = [
  "bg-slate-900 text-slate-400",
  "bg-sky-900 text-slate-200",
  "bg-sky-800 text-slate-100",
  "bg-sky-700 text-white",
  "bg-sky-600 text-white",
];

const navButtonClass =
  "rounded-md border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-300 hover:border-sky-400";

export function MonthCalendar({ selectedDate, today, counts, onSelect }: MonthCalendarProps) {
  const [month, setMonth] = useState(() => {
    const initial = parseLocalDay(selectedDate);
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const leadingBlanks = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) =>
      formatLocalDay(new Date(year, monthIndex, index + 1))
    ),
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setMonth(new Date(year, monthIndex - 1, 1))} className={navButtonClass}>
          ‹
        </button>
        <span className="text-sm font-medium text-slate-200">{formatMonthTitle(month)}</span>
        <button type="button" onClick={() => setMonth(new Date(year, monthIndex + 1, 1))} className={navButtonClass}>
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {weekdayLabels.map((label, index) => (
          <span key={index} className="text-center text-xs text-slate-500">
            {label}
          </span>
        ))}
        {cells.map((date, index) => {
          if (date === null) {
            return <span key={`blank-${index}`} />;
          }
          const count = counts.get(date) ?? 0;
          const isFuture = date > today;
          const isSelected = date === selectedDate;
          return (
            <button
              key={date}
              type="button"
              disabled={isFuture}
              onClick={() => onSelect(date)}
              className={`relative aspect-square rounded-md text-xs ${heatClasses[heatLevel(count)]} ${
                isSelected ? "ring-1 ring-white" : ""
              } ${isFuture ? "opacity-25" : ""}`}
            >
              {parseLocalDay(date).getDate()}
              {count > 0 && <span className="absolute bottom-0.5 right-1 text-[10px]">{count}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-end gap-1 text-xs text-slate-500">
        moins
        {heatClasses.map((className, index) => (
          <span key={index} className={`size-3 rounded-sm ${className.split(" ")[0]}`} />
        ))}
        plus
      </div>
    </div>
  );
}
