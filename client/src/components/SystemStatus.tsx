import { formatDateTime, formatUptime } from "../format";
import type { SystemInfo } from "../types";

interface SystemStatusProps {
  system: SystemInfo | null;
  error: boolean;
}

export function SystemStatus({ system, error }: SystemStatusProps) {
  if (error || !system) {
    return (
      <section className="rounded-lg border border-slate-800 bg-slate-900 p-4 text-sm text-slate-400">
        {error ? "Serveur injoignable" : "Chargement..."}
      </section>
    );
  }

  const usedPercent = system.storage ? Math.round(100 - system.storage.percentFree) : 0;

  return (
    <section className="grid gap-4 rounded-lg border border-slate-800 bg-slate-900 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <p className="text-slate-400">Statut</p>
        <p className="flex items-center gap-2 font-medium">
          <span
            className={`h-2.5 w-2.5 rounded-full ${system.status === "ok" ? "bg-emerald-400" : "bg-amber-400"}`}
          />
          {system.ringConnected ? "Ring connecté" : "Ring déconnecté"}
        </p>
      </div>
      <div>
        <p className="text-slate-400">Uptime</p>
        <p className="font-medium">{formatUptime(system.uptimeSeconds)}</p>
      </div>
      <div>
        <p className="text-slate-400">Caméras</p>
        <p className="font-medium">
          {system.cameras.length > 0 ? system.cameras.map((camera) => camera.name).join(", ") : "-"}
        </p>
        {system.activeRecordingsCount > 0 && (
          <p className="text-rose-400">{system.activeRecordingsCount} enregistrement en cours</p>
        )}
      </div>
      <div>
        <p className="text-slate-400">Dernier événement</p>
        <p className="font-medium">{system.lastEventAt ? formatDateTime(system.lastEventAt) : "-"}</p>
      </div>
      {system.storage && (
        <div className="sm:col-span-2 lg:col-span-4">
          <p className="mb-1 flex justify-between text-slate-400">
            <span>Stockage</span>
            <span>
              {system.storage.freeGb} Go libres / {system.storage.totalGb} Go
            </span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full bg-sky-400" style={{ width: `${usedPercent}%` }} />
          </div>
        </div>
      )}
    </section>
  );
}
