import { cameraColor, formatCameraName, formatTime, secondsOfDay } from "../format";
import type { Recording } from "../types";

interface TimelineProps {
  recordings: Recording[];
  cameras: string[];
  selectedFilename: string | null;
  onSelect: (recording: Recording) => void;
}

const hourMarks = [0, 3, 6, 9, 12, 15, 18, 21, 24];

export function Timeline({ recordings, cameras, selectedFilename, onSelect }: TimelineProps) {
  const lanes = cameras.filter((camera) => recordings.some((recording) => recording.camera === camera));

  return (
    <section className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-4">
      <h2 className="text-sm font-medium text-slate-300">Timeline</h2>
      <div className="overflow-x-auto">
        <div className="min-w-[640px] space-y-2">
          {lanes.map((camera) => (
            <div key={camera} className="flex items-center gap-3">
              <span className="w-24 shrink-0 truncate text-xs text-slate-400">
                {formatCameraName(camera)}
              </span>
              <div className="relative h-8 flex-1 rounded bg-slate-800">
                {recordings
                  .filter((recording) => recording.camera === camera)
                  .map((recording) => (
                    <button
                      key={recording.filename}
                      type="button"
                      title={`${formatTime(recording.timestamp)} - ${recording.action}`}
                      onClick={() => onSelect(recording)}
                      style={{ left: `${(secondsOfDay(recording.timestamp) / 86400) * 100}%` }}
                      className={`absolute top-1 h-6 w-1.5 -translate-x-1/2 rounded-sm ${cameraColor(camera, cameras)} ${
                        recording.filename === selectedFilename
                          ? "ring-2 ring-white"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    />
                  ))}
              </div>
            </div>
          ))}
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0" />
            <div className="relative h-4 flex-1 text-[10px] text-slate-500">
              {hourMarks.map((hour) => (
                <span
                  key={hour}
                  style={{ left: `${(hour / 24) * 100}%` }}
                  className="absolute -translate-x-1/2"
                >
                  {hour}h
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
