import { useRef, useState } from 'react';
import { Download, Play, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { DIFFICULTIES } from '../game/config';
import type { SaveSlotId, SaveSlotInfo } from '../game/types';
import { usePersistentStorage } from '../hooks/usePersistentStorage';
import { downloadSave } from './downloadSave';

interface SavesModalProps {
  loadSlots: () => SaveSlotInfo[];
  onPlay: (slot: SaveSlotInfo) => void;
  onDelete: (slot: SaveSlotId) => void;
  onExport: (slot: SaveSlotId) => { name: string; text: string };
  onImport: (slot: SaveSlotId, text: string) => string | null;
  onClose: () => void;
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

type Confirming = { slot: SaveSlotId; action: 'delete' } | { slot: SaveSlotId; action: 'import'; text: string } | null;

// Partidas guardadas: tres espacios para continuar, borrar, descargar o cargar desde un archivo.
export function SavesModal({ loadSlots, onPlay, onDelete, onExport, onImport, onClose }: SavesModalProps) {
  const [slots, setSlots] = useState(loadSlots);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const importTarget = useRef<SaveSlotId>(1);
  const storage = usePersistentStorage();

  const importText = (slot: SaveSlotId, text: string) => {
    const error = onImport(slot, text);
    setMessage(error ? { text: error, error: true } : { text: `Partida cargada en el espacio ${slot}.`, error: false });
    setSlots(loadSlots());
  };

  const pickFile = (slot: SaveSlotId) => {
    importTarget.current = slot;
    fileRef.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const slot = importTarget.current;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setMessage({ text: 'No se pudo abrir el archivo.', error: true });
      return;
    }
    setMessage(null);
    if (slots.find((s) => s.slot === slot)?.empty) importText(slot, text);
    else setConfirming({ slot, action: 'import', text });
  };

  const confirm = () => {
    if (!confirming) return;
    if (confirming.action === 'import') {
      importText(confirming.slot, confirming.text);
    } else {
      onDelete(confirming.slot);
      setMessage({ text: `Borraste la partida del espacio ${confirming.slot}.`, error: false });
      setSlots(loadSlots());
    }
    setConfirming(null);
  };

  return (
    <div
      data-modal-open="true"
      data-testid="saves-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Partidas guardadas"
    >
      <div className="goh-panel w-full max-w-xl max-h-[94dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8]">Partidas guardadas</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar partidas"
            className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4">
          <ul className="divide-y divide-white/10">
            {slots.map((s) => (
              <li key={s.slot} data-testid={`save-slot-${s.slot}`} data-empty={s.empty ? 'true' : 'false'} className="py-3 first:pt-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#fbf5e8]">
                      Espacio {s.slot}
                      {s.run && ` · ${s.run.biomeName}, día ${s.run.night}`}
                      {s.active && <span className="ml-2 text-[11px] font-semibold text-[#86efac]">En uso</span>}
                    </div>
                    <div className="text-xs text-[#b8ae9c]">{describeSlot(s)}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`slot-play-${s.slot}`}
                      onClick={() => onPlay(s)}
                      className="goh-btn-primary rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      {s.run ? 'Continuar' : 'Empezar'}
                    </button>
                    {!s.empty && (
                      <IconButton label={`Descargar la partida del espacio ${s.slot}`} testId={`slot-export-${s.slot}`} onClick={() => downloadSave(onExport(s.slot))}>
                        <Download className="w-4 h-4" aria-hidden="true" />
                      </IconButton>
                    )}
                    <IconButton label={`Cargar un archivo en el espacio ${s.slot}`} testId={`slot-import-${s.slot}`} onClick={() => pickFile(s.slot)}>
                      <Upload className="w-4 h-4" aria-hidden="true" />
                    </IconButton>
                    {!s.empty && (
                      <IconButton
                        label={`Borrar la partida del espacio ${s.slot}`}
                        testId={`slot-delete-${s.slot}`}
                        onClick={() => setConfirming({ slot: s.slot, action: 'delete' })}
                      >
                        <Trash2 className="w-4 h-4 text-[#fca5a5]" aria-hidden="true" />
                      </IconButton>
                    )}
                  </div>
                </div>

                {confirming?.slot === s.slot && (
                  <div data-testid="slot-confirm" className="mt-2 rounded-lg bg-[#2b1a14] px-3 py-2.5 text-xs text-[#fde2d0] space-y-2">
                    <p>
                      {confirming.action === 'delete'
                        ? 'Se borra todo lo de este espacio: la partida, las armas y las mejoras. No se puede deshacer.'
                        : 'El archivo reemplaza lo que hay en este espacio. Descarga primero la partida actual si quieres conservarla.'}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-testid="slot-confirm-yes"
                        onClick={confirm}
                        className="rounded-lg bg-[#991b1b] hover:bg-[#b91c1c] px-3 py-1.5 font-bold text-white cursor-pointer"
                      >
                        {confirming.action === 'delete' ? 'Borrar' : 'Reemplazar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(null)}
                        className="goh-btn-secondary rounded-lg px-3 py-1.5 font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>

          {message && (
            <p role="status" data-testid="saves-message" className={`pt-2 text-xs font-semibold ${message.error ? 'text-[#fca5a5]' : 'text-[#86efac]'}`}>
              {message.text}
            </p>
          )}

          <div className="mt-3 border-t border-white/10 pt-3 text-xs text-[#b8ae9c] leading-relaxed space-y-2">
            <p>
              La partida se guarda sola en este navegador. Si borras sus datos o juegas en modo incógnito, se pierde: descárgala de
              vez en cuando. Con el archivo también puedes seguir en otro aparato.
            </p>
            {storage.state === 'protected' && (
              <p className="flex items-center gap-1.5 text-[#86efac]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                El navegador no la borrará por falta de espacio.
              </p>
            )}
            {storage.state === 'unprotected' && (
              <button
                type="button"
                onClick={() => void storage.request()}
                className="goh-btn-secondary rounded-lg px-3 py-1.5 font-semibold text-[#f4eee1] cursor-pointer"
              >
                Pedir al navegador que no la borre
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            data-testid="save-file-input"
            className="hidden"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
}

function describeSlot(s: SaveSlotInfo): string {
  if (s.empty) return 'Vacío';
  const parts = [
    s.run && `${s.run.isInfinite ? 'Infinito' : DIFFICULTIES[s.run.difficulty].name}, ${s.run.gold} de oro`,
    !s.run && 'Sin campaña en curso',
    s.kingdoms > 0 && `${s.kingdoms} ${s.kingdoms === 1 ? 'reino conquistado' : 'reinos conquistados'}`,
    s.savedAt && `guardada el ${DATE_FORMAT.format(s.savedAt)}`,
  ];
  return parts.filter(Boolean).join(' · ');
}

function IconButton({ label, testId, onClick, children }: { label: string; testId: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      onClick={onClick}
      className="goh-btn-secondary h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
    >
      {children}
    </button>
  );
}

interface ReplaceRunModalProps {
  run: { biomeName: string; night: number };
  freeSlot: SaveSlotId | null;
  onUseFreeSlot: () => void;
  onReplace: () => void;
  onCancel: () => void;
}

// Aviso antes de empezar otra partida encima de una guardada.
export function ReplaceRunModal({ run, freeSlot, onUseFreeSlot, onReplace, onCancel }: ReplaceRunModalProps) {
  return (
    <div
      data-modal-open="true"
      data-testid="replace-run-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Ya tienes una partida"
    >
      <div className="goh-panel w-full max-w-sm rounded-xl p-5 text-[#f4eee1] space-y-3">
        <h2 className="font-display text-lg font-bold text-[#fbf5e8]">Ya tienes una partida</h2>
        <p className="text-sm text-[#d6cbb8] leading-relaxed">
          Vas en {run.biomeName}, día {run.night}. Si empiezas otra aquí, esa se borra.
        </p>
        <div className="space-y-2">
          {freeSlot && (
            <button
              type="button"
              data-testid="use-free-slot-btn"
              onClick={onUseFreeSlot}
              className="goh-btn-primary w-full rounded-lg px-3 py-2 text-xs font-bold cursor-pointer"
            >
              Conservarla y empezar en el espacio {freeSlot}
            </button>
          )}
          {freeSlot && <p className="text-[11px] text-[#b8ae9c]">El otro espacio empieza de cero, sin tus armas ni mejoras.</p>}
          <button
            type="button"
            data-testid="replace-run-btn"
            onClick={onReplace}
            className="w-full rounded-lg bg-[#25181b] hover:bg-[#382026] border border-[#f87171]/40 px-3 py-2 text-xs font-bold text-[#fecaca] cursor-pointer"
          >
            Borrarla y empezar aquí
          </button>
          <button type="button" onClick={onCancel} className="goh-btn-secondary w-full rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
