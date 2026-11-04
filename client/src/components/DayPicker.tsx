import type { RecordingDay } from "../types";

interface DayPickerProps {
  days: RecordingDay[];
  selectedDate: string;
  onSelect: (date: string) => void;
}

export function DayPicker({ days, selectedDate, onSelect }: DayPickerProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <input
          type="date"
          value={selectedDate}
          onChange={(event) => event.target.value && onSelect(event.target.value)}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
        />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            onClick={() => onSelect(day.date)}
            className={`shrink-0 rounded-md border px-3 py-1.5 text-sm ${
              day.date === selectedDate
                ? "border-sky-400 bg-sky-400/10 text-sky-300"
                : "border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            {day.date} <span className="text-slate-500">({day.count})</span>
          </button>
        ))}
      </div>
    </section>
  );
}
