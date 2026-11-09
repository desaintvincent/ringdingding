import { useEffect, useMemo, useState } from "react";
import { fetchDays, fetchRecordings, fetchSystem } from "./api";
import { DayPicker } from "./components/DayPicker";
import { RecordingList } from "./components/RecordingList";
import { SystemStatus } from "./components/SystemStatus";
import { Timeline } from "./components/Timeline";
import { VideoPlayer } from "./components/VideoPlayer";
import { cameraKey, formatCameraName, formatLocalDay } from "./format";
import type { Recording, RecordingDay, SystemInfo } from "./types";

const systemRefreshMs = 15000;

export function App() {
  const [system, setSystem] = useState<SystemInfo | null>(null);
  const [systemError, setSystemError] = useState(false);
  const [days, setDays] = useState<RecordingDay[]>([]);
  const [selectedDate, setSelectedDate] = useState(formatLocalDay(new Date()));
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [cameraFilter, setCameraFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Recording | null>(null);

  useEffect(() => {
    const load = () => {
      fetchSystem()
        .then((info) => {
          setSystem(info);
          setSystemError(false);
        })
        .catch(() => setSystemError(true));
    };

    load();
    const timer = setInterval(load, systemRefreshMs);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetchDays()
      .then((list) => {
        setDays(list);
        const today = formatLocalDay(new Date());
        if (list.length > 0 && !list.some((day) => day.date === today)) {
          setSelectedDate(list[0].date);
        }
      })
      .catch(() => setDays([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSelected(null);
    fetchRecordings(selectedDate)
      .then((list) => {
        if (!cancelled) {
          setRecordings(list);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRecordings([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const cameras = useMemo(
    () =>
      [
        ...new Set([
          ...(system?.cameras ?? []).map((camera) => cameraKey(camera.name)),
          ...recordings.map((recording) => recording.camera),
        ]),
      ].sort(),
    [system, recordings]
  );

  const visibleRecordings = useMemo(
    () => recordings.filter((recording) => !cameraFilter || recording.camera === cameraFilter),
    [recordings, cameraFilter]
  );

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 pb-12">
      <h1 className="text-xl font-semibold">RingDingDing</h1>
      <SystemStatus system={system} error={systemError} />
      <DayPicker days={days} selectedDate={selectedDate} onSelect={setSelectedDate} />
      {cameras.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {[null, ...cameras].map((camera) => (
            <button
              key={camera ?? "all"}
              type="button"
              onClick={() => setCameraFilter(camera)}
              className={`rounded-full border px-3 py-1 text-sm ${
                camera === cameraFilter
                  ? "border-sky-400 bg-sky-400/10 text-sky-300"
                  : "border-slate-700 text-slate-300"
              }`}
            >
              {camera ? formatCameraName(camera) : "Toutes"}
            </button>
          ))}
        </div>
      )}
      {selected && <VideoPlayer recording={selected} onClose={() => setSelected(null)} />}
      <Timeline
        recordings={visibleRecordings}
        cameras={cameras}
        lanes={cameraFilter ? [cameraFilter] : cameras}
        selectedFilename={selected?.filename ?? null}
        onSelect={setSelected}
      />
      <RecordingList
        recordings={visibleRecordings}
        cameras={cameras}
        selectedFilename={selected?.filename ?? null}
        onSelect={setSelected}
      />
    </main>
  );
}
