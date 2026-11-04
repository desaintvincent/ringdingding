import { recordingUrl } from "../api";
import { formatCameraName, formatDateTime, formatSize } from "../format";
import type { Recording } from "../types";

interface VideoPlayerProps {
  recording: Recording;
  onClose: () => void;
}

export function VideoPlayer({ recording, onClose }: VideoPlayerProps) {
  return (
    <section className="space-y-3 rounded-lg border border-slate-800 bg-slate-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-medium">{formatCameraName(recording.camera)}</h2>
          <p className="text-sm text-slate-400">
            {formatDateTime(recording.timestamp)} - {recording.action} - {formatSize(recording.sizeBytes)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-slate-700 px-3 py-1 text-sm text-slate-300"
        >
          Fermer
        </button>
      </div>
      <video
        key={recording.filename}
        src={recordingUrl(recording.filename)}
        controls
        autoPlay
        playsInline
        className="aspect-video w-full rounded bg-black"
      />
      {recording.description && <p className="text-sm text-slate-300">{recording.description}</p>}
      <a
        href={recordingUrl(recording.filename, true)}
        className="inline-block rounded-md bg-sky-500 px-3 py-1.5 text-sm font-medium text-slate-950"
      >
        Télécharger
      </a>
    </section>
  );
}
