import { cameraColor, formatCameraName, formatSize, formatTime } from "../format";
import type { Recording } from "../types";

interface RecordingListProps {
  recordings: Recording[];
  cameras: string[];
  selectedFilename: string | null;
  onSelect: (recording: Recording) => void;
}

export function RecordingList({ recordings, cameras, selectedFilename, onSelect }: RecordingListProps) {
  if (recordings.length === 0) {
    return <p className="text-sm text-slate-500">Aucun enregistrement</p>;
  }

  return (
    <ul className="divide-y divide-slate-800 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
      {recordings.map((recording) => (
        <li key={recording.filename}>
          <button
            type="button"
            onClick={() => onSelect(recording)}
            className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-slate-800 ${
              recording.filename === selectedFilename ? "bg-slate-800" : ""
            }`}
          >
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${cameraColor(recording.camera, cameras)}`} />
            <span className="font-mono">{formatTime(recording.timestamp)}</span>
            <span className="flex-1 truncate">{formatCameraName(recording.camera)}</span>
            <span className="text-slate-400">{recording.action}</span>
            <span className="text-slate-500">{formatSize(recording.sizeBytes)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
