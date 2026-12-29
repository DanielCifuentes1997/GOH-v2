import {
  ArrowRight,
  BookOpen,
  Compass,
  Crown,
  Download,
  Home,
  Keyboard,
  Moon,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Smartphone,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { BIOME_ORDER, DIFFICULTIES, getMissions } from '../game/config';
import { getControlKeyLabels } from '../game/rules';
import type { BiomeId, ControlScheme, RunStats } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

// ============================================================================
// 0. WELCOME / HOW-TO-PLAY INTRO MODAL (First launch & Title "Cómo Jugar")
// ============================================================================

interface WelcomeIntroModalProps {
  touchMode: boolean;
  onStartPlaying: () => void;
  onOpenCodex: () => void;
  onClose: () => void;
}

export function WelcomeIntroModal({
  touchMode,
  onStartPlaying,
  onOpenCodex,
  onClose,
}: WelcomeIntroModalProps) {
  return (
    <div
      data-modal-open="true"
      data-testid="welcome-intro-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenido a GOH — Guardians of the Hold"
    >
      <div className="goh-panel w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        {/* Compact Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#f0c76e]">
              GOH — Guardians of the Hold
            </div>
            <h2 className="font-display text-base sm:text-xl font-extrabold text-[#fbf5e8] truncate">
              ¿De qué trata el juego?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar introducción"
            className="goh-btn-secondary flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable 3-Pillar Game Loop (fits in 1 screen on landscape phones!) */}
        <div className="flex-1 overflow-y-auto px-3.5 py-2.5 sm:px-5 sm:py-4 space-y-2.5 sm:space-y-3.5">
          <p className="text-xs sm:text-sm text-[#e6dcc8] leading-snug">
            Eres el guardián de un castillo medieval en 3D.{' '}
            <span className="text-[#fde68a] font-semibold">
              Construye tu fortaleza, explora islas y cuevas, y sobrevive al ejército enemigo, que ataca de día o de noche.
            </span>
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-lg bg-[#121822] border border-[#facc15]/30 p-2.5 sm:p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#fde047]">
                <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>1. Día: Construye</span>
              </div>
              <p className="text-[11px] text-[#cbd5e1] leading-snug">
                Explora la isla, abre cofres con oro, coloca <strong>cimientos donde quieras</strong> y construye
                granjas, torres y cuarteles para reclutar tropas.
              </p>
            </div>

            <div className="rounded-lg bg-[#121822] border border-[#60a5fa]/30 p-2.5 sm:p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#93c5fd]">
                <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>2. Batalla: Defiende</span>
              </div>
              <p className="text-[11px] text-[#cbd5e1] leading-snug">
                Cuando estés listo, pulsa <strong>Batalla</strong>. Combate junto a tu ejército, esquiva ataques con{' '}
                <strong>Dash</strong> y protege tu Castillo. Cuando tu ejército esté listo, ataca la fortaleza enemiga y destrúyela.
              </p>
            </div>

            <div className="rounded-lg bg-[#121822] border border-[#c084fc]/30 p-2.5 sm:p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#e9d5ff]">
                <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>3. Crece y Conquista</span>
              </div>
              <p className="text-[11px] text-[#cbd5e1] leading-snug">
                Gana <strong>Coronas</strong> para mejorar armas y vida en la <strong>Armería</strong>, cambia entre
                5 comandantes y conquista los 3 biomas.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#0e141c] border border-white/10 px-3 py-2 text-[11px] text-[#cbd5e1] flex items-center gap-2">
            {touchMode ? (
              <Smartphone className="w-4 h-4 text-[#6ee7b7] shrink-0" aria-hidden="true" />
            ) : (
              <Compass className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
            )}
            <span>
              {touchMode
                ? 'En celular: usa el joystick izquierdo para moverte, los botones derechos para atacar/esquivar, y 2 dedos para acercar o alejar la cámara.'
                : 'En PC: muévete con W A S D, ataca con Clic Izquierdo, Dash con Espacio y usa los botones en pantalla a 1 clic.'}
            </span>
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="shrink-0 px-3.5 py-2.5 sm:px-5 sm:py-3 border-t border-white/10 bg-[#0e131b] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenCodex}
            className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
            <span>Guía detallada</span>
          </button>
          <button
            type="button"
            data-testid="welcome-intro-confirm-btn"
            onClick={onStartPlaying}
            className="goh-btn-primary rounded-lg px-4 sm:px-6 py-2 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Shield className="w-4 h-4" aria-hidden="true" />
            <span>¡Entendido, a jugar!</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 1. CONTROLS REFERENCE MODAL
// ============================================================================

interface ControlsModalProps {
  controlScheme: ControlScheme;
  onChangeControlScheme: (scheme: ControlScheme) => void;
  onClose: () => void;
}

export function ControlsModal({ controlScheme, onChangeControlScheme, onClose }: ControlsModalProps) {
  const kl = getControlKeyLabels(controlScheme);

  const touchRows: Array<[string, string]> = [
    ['Joystick Izquierdo', 'Mover al héroe (o posicionar cimientos)'],
    ['Botón ATACAR', 'Mantén presionado para atacar o picar vetas de oro'],
    ['Dash / Esp / Cmd', 'Esquivar, Habilidad del Arma y Habilidad del Comandante'],
    ['2 Dedos (Pellizco)', 'Acercar o alejar la cámara 3D · Arrastrar fondo: rotar'],
    ['Botón del ojo', 'Pasar a la vista cercana; ahí arrastrar el fondo mueve la mirada'],
    ['Barra Inferior', 'Cambiar armas, colocar cimiento, abrir Ejército o iniciar la Batalla'],
  ];

  const rows: Array<[string, string]> =
    controlScheme === 'wasd'
      ? [
          ['W A S D / Flechas', 'Mover al héroe (o mover el cimiento cuando colocas uno)'],
          ['Clic Izq. / J / Auto', 'Atacar enemigos automáticamente o picar vetas de oro y cristales'],
          ['Espacio / Shift', 'Dash rápido con invulnerabilidad'],
          ['Q / Clic Derecho', 'Lanzar Habilidad Especial del arma'],
          ['R', 'Activar Habilidad Única de tu Comandante'],
          ['E / Clic en Botón', 'Interactuar: Castillo, construir, cofres, cuevas, barco o confirmar'],
          ['B -> Clic Izq. / E', 'Activar/Cancelar cimiento y colocarlo con Clic Izquierdo o E'],
          ['Z · X · C · V (o Clic)', 'Órdenes de Escolta: Seguir [Z] · Cargar [X] · Mantener [C] · Retirada [V]'],
          ['Z · H · U', 'Sin escolta, [Z] la llama · [H] la manda a la base · [U] todos a defender la muralla'],
          ['I · F · Enter', 'Muralla: trazarla o abrir su menú [I] · Velocidad [F] · Atacar la fortaleza [Enter]'],
          ['Tab', 'Abrir tu Ejército: escolta, comandante, reliquias y estado del reino'],
          ['O', 'Ver las misiones y los pasos de la de hoy'],
          ['G', 'Abrir Guía Rápida / Códice (triángulo táctico, tropas y terreno)'],
          ['L · T · N', 'Subir Nivel Señor [L] · Armería [T] · Iniciar Batalla [N]'],
          ['1 · 2 · 3', 'Cambiar arma (Espada, Arco, Báculo)'],
          ['Arrastrar Der. / Rueda', 'Rotar cámara táctica y hacer zoom'],
          ['Y', 'Vista cercana: el ratón mira, la rueda acerca hasta los ojos del héroe y con Alt aparece el cursor para los botones'],
          ['P / Escape · M', 'Pausar / Cancelar · M Silenciar audio'],
        ]
      : [
          ['Flechas (↑ ↓ ← →)', 'Mover al héroe (o mover el cimiento cuando [Q] está activo)'],
          ['A / Clic Izquierdo / Auto', 'Atacar enemigos automáticamente o picar vetas de oro y cristales'],
          ['S / Espacio / Clic Der.', 'Lanzar Habilidad Especial del arma'],
          ['D · F', 'Dash rápido [D] · Habilidad del Comandante [F]'],
          ['Q -> Flechas -> W / Clic', 'Activar/Cancelar cimiento y colocarlo con W o Clic Izquierdo'],
          ['C / Clic en Botón', 'Mejorar Castillo, construir, abrir cofres, entrar a cuevas o barco'],
          ['E · X · H · J (o Clic)', 'Órdenes de Escolta: Seguir [E] · Cargar [X] · Mantener [H] · Retirada [J]'],
          ['E · B · U', 'Sin escolta, [E] la llama · [B] la manda a la base · [U] todos a defender la muralla'],
          ['I · N · Enter', 'Muralla: trazarla o abrir su menú [I] · Velocidad [N] · Atacar la fortaleza [Enter]'],
          ['Z · O · G · L · T · K', 'Ejército [Z] · Misiones [O] · Guía [G] · Señor [L] · Armería [T] · Batalla [K]'],
          ['1 · 2 · 3', 'Cambiar arma (Espada, Arco, Báculo)'],
          ['R / Arrastrar Der. / Rueda', 'Rotar cámara táctica y hacer zoom'],
          ['Y', 'Vista cercana: el ratón mira, la rueda acerca hasta los ojos del héroe y con Alt aparece el cursor para los botones'],
          ['P / Escape · V', 'Pausar / Cancelar · V Silenciar audio'],
        ];

  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Controles del juego"
    >
      <div className="goh-panel w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-[#fbf5e8] truncate">
              Controles — GOH
            </h2>
            <p className="text-[11px] text-[#b8ae9c] truncate">
              Optimizado para táctil en celular y teclado/ratón en PC.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar controles"
            className="goh-btn-secondary flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4 space-y-3">
          {/* Mobile Touch Reference */}
          <div className="rounded-lg bg-[#0f1620] border border-[#34d399]/25 p-2.5 sm:p-3">
            <div className="text-[11px] font-bold text-[#6ee7b7] mb-1.5 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Controles en Celular / Táctil</span>
            </div>
            <div className="divide-y divide-white/8">
              {touchRows.map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-3 py-1.5 text-[11px] sm:text-xs">
                  <span className="font-bold text-[#fde68a] whitespace-nowrap">{keys}</span>
                  <span className="text-[#d6cbb8] text-right">{desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Control Scheme Switcher (PC) */}
          <div className="rounded-lg bg-[#0f141c] border border-white/10 p-2.5">
            <div className="text-[11px] font-semibold text-[#d6cbb8] mb-1.5 flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-[#f0c76e]" aria-hidden="true" />
              <span>Esquema de teclado PC: {kl.schemeName}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="scheme-btn-wasd"
                onClick={() => onChangeControlScheme('wasd')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  controlScheme === 'wasd'
                    ? 'bg-[#c88d2c] text-[#161108]'
                    : 'bg-[#1a212b] text-[#c7bca7] hover:text-white'
                }`}
              >
                WASD Moderno (Recomendado)
              </button>
              <button
                type="button"
                data-testid="scheme-btn-classic"
                onClick={() => onChangeControlScheme('classic')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  controlScheme === 'classic'
                    ? 'bg-[#c88d2c] text-[#161108]'
                    : 'bg-[#1a212b] text-[#c7bca7] hover:text-white'
                }`}
              >
                Flechas Clásico
              </button>
            </div>
          </div>

          <div className="divide-y divide-white/8">
            {rows.map(([keys, desc]) => (
              <div key={keys} className="flex items-center justify-between gap-3 py-1.5 text-[11px] sm:text-xs">
                <span className="font-mono-num font-bold text-[#f0c76e] whitespace-nowrap">{keys}</span>
                <span className="text-[#d6cbb8] text-right">{desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3 border-t border-white/10 bg-[#0e131b] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="goh-btn-primary rounded-lg px-5 py-2 text-xs font-bold cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. PAUSE MODAL (Compact 2-column mobile landscape layout — ZERO cut-off!)
// ============================================================================

interface PauseModalProps {
  biomeName: string;
  night: number;
  pendingCrowns?: number;
  saveFailed: boolean;
  onDownloadSave: () => void;
  muted: boolean;
  musicMuted: boolean;
  autoAttack: boolean;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleAutoAttack: () => void;
  touchMode?: boolean;
  onToggleTouchMode?: () => void;
  controlScheme?: ControlScheme;
  onChangeControlScheme?: (scheme: ControlScheme) => void;
  onResume: () => void;
  onOpenArmory: () => void;
  onOpenCodex: () => void;
  onRestart: () => void;
  // Sin valor cuando el día no se puede repetir (al amanecer o con la partida ganada).
  onRepeatDay?: () => void;
  onOpenControls: () => void;
  onReturnTitle: () => void;
}

function PauseSwitch({ label, on, onClick, testId }: { label: string; on: boolean; onClick: () => void; testId: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      data-testid={testId}
      onClick={onClick}
      className="rounded-lg bg-[#0f141c] hover:bg-[#1a212b] border border-white/10 px-2 py-1.5 text-[11px] text-[#d6cbb8] cursor-pointer"
    >
      {label}: <span className={`font-bold ${on ? 'text-[#86efac]' : 'text-[#94a3b8]'}`}>{on ? 'Sí' : 'No'}</span>
    </button>
  );
}

export function PauseModal({
  biomeName,
  night,
  pendingCrowns = 0,
  saveFailed,
  onDownloadSave,
  muted,
  musicMuted,
  autoAttack,
  onToggleMute,
  onToggleMusic,
  onToggleAutoAttack,
  touchMode = false,
  onToggleTouchMode,
  controlScheme = 'wasd',
  onChangeControlScheme,
  onResume,
  onOpenArmory,
  onOpenCodex,
  onRestart,
  onRepeatDay,
  onOpenControls,
  onReturnTitle,
}: PauseModalProps) {
  const [confirming, setConfirming] = useState<'repeat' | 'restart' | null>(null);

  return (
    <div
      data-modal-open="true"
      data-testid="pause-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/74 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Partida en pausa"
    >
      <div className="goh-panel w-full max-w-md sm:max-w-lg max-h-[94dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        {/* Header */}
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-[#f0c76e] font-semibold truncate">
              {biomeName} · Día {night}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#fbf5e8] leading-tight">
              Partida en Pausa
            </h2>
          </div>
          <span className={`text-[11px] font-semibold shrink-0 ${saveFailed ? 'text-[#fca5a5]' : 'text-[#86efac]'}`}>
            {saveFailed ? 'No se pudo guardar' : 'Partida guardada'}
          </span>
        </div>

        {/* Scrollable Content (fits 100% without scroll on 844x390 and 667x375!) */}
        <div className="flex-1 overflow-y-auto px-4 py-2.5 sm:px-5 sm:py-4 space-y-2.5">
          {pendingCrowns > 0 && (
            <p className="rounded-md bg-[#2a1f0e] border border-[#f59e0b]/35 px-2.5 py-1.5 text-[11px] text-[#fde68a] text-center">
              +{pendingCrowns} coronas provisionales: gana la batalla para depositarlas.
            </p>
          )}

          {saveFailed && (
            <p role="alert" className="rounded-md bg-[#3a1512] px-2.5 py-1.5 text-xs text-[#fecaca]">
              Este navegador no dejó guardar la partida. Descárgala para no perderla.
            </p>
          )}

          {/* Primary Resume CTA */}
          <button
            type="button"
            data-testid="pause-resume-btn"
            onClick={onResume}
            className="goh-btn-primary w-full rounded-lg px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Continuar Partida</span>
          </button>

          {confirming && (
            <div
              data-testid="pause-confirm"
              className="rounded-lg bg-[#1d1710] border border-[#f0c76e]/50 px-3 py-2.5 space-y-2 text-center"
            >
              <p className="text-xs text-[#f4eee1]">
                {confirming === 'repeat'
                  ? `Vuelves al amanecer del Día ${night} con el oro, las tropas, los edificios, los cofres y los enemigos como estaban. Pierdes lo que hiciste hoy.`
                  : 'Empiezas la campaña desde el Día 1 y pierdes todo el avance de esta partida.'}
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                <button
                  type="button"
                  data-testid="pause-confirm-yes"
                  onClick={confirming === 'repeat' ? onRepeatDay : onRestart}
                  className="goh-btn-primary rounded-lg px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  {confirming === 'repeat' ? `Sí, repetir el Día ${night}` : 'Sí, empezar de cero'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Compact 2-Column Action Grid so ALL options stay visible on landscape phone */}
          <div className={`${confirming ? 'hidden' : 'grid'} grid-cols-2 gap-1.5 sm:gap-2`}>
            {onRepeatDay && (
              <button
                type="button"
                data-testid="pause-repeat-day-btn"
                onClick={() => setConfirming('repeat')}
                className="goh-btn-secondary col-span-2 rounded-lg px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#facc15] shrink-0" aria-hidden="true" />
                <span className="truncate">Repetir el Día {night}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenArmory}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-[#f5c84c] shrink-0" aria-hidden="true" />
              <span className="truncate">Armería</span>
            </button>

            <button
              type="button"
              onClick={onOpenCodex}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span className="truncate">Guía y Códice</span>
            </button>

            {onToggleTouchMode && (
              <button
                type="button"
                data-testid="toggle-touch-mode-btn"
                onClick={onToggleTouchMode}
                className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" aria-hidden="true" />
                <span className="truncate">Táctil: {touchMode ? 'Sí' : 'No'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenControls}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span className="truncate">Controles</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirming('restart')}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span className="truncate">Reiniciar Día 1</span>
            </button>

            <button
              type="button"
              data-testid="pause-return-title-btn"
              onClick={onReturnTitle}
              className="rounded-lg bg-[#25181b] hover:bg-[#382026] border border-[#f87171]/40 px-3 py-2 text-xs font-bold text-[#fecaca] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Menú Principal</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="pause-download-btn"
            onClick={onDownloadSave}
            className="goh-btn-secondary w-full rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" aria-hidden="true" />
            <span>Descargar la partida en un archivo</span>
          </button>

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <PauseSwitch label="Sonido" on={!muted} onClick={onToggleMute} testId="pause-sound-btn" />
            <PauseSwitch label="Música" on={!musicMuted} onClick={onToggleMusic} testId="toggle-music-btn" />
            <PauseSwitch label="Ataque automático" on={autoAttack} onClick={onToggleAutoAttack} testId="pause-auto-attack-btn" />
          </div>

          <PWAInstallButton variant="menu" />

          {/* PC Control Scheme Quick Toggle (hidden when touchMode is active to save space) */}
          {onChangeControlScheme && !touchMode && (
            <div className="rounded-lg bg-[#0f141c] border border-white/10 p-2">
              <div className="text-[10px] font-semibold text-[#b8ae9c] mb-1 text-center">
                Controles de PC
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="pause-scheme-wasd"
                  onClick={() => onChangeControlScheme('wasd')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    controlScheme === 'wasd'
                      ? 'bg-[#c88d2c] text-[#161108]'
                      : 'bg-[#1a212b] text-[#c7bca7] hover:text-white'
                  }`}
                >
                  WASD Moderno
                </button>
                <button
                  type="button"
                  data-testid="pause-scheme-classic"
                  onClick={() => onChangeControlScheme('classic')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    controlScheme === 'classic'
                      ? 'bg-[#c88d2c] text-[#161108]'
                      : 'bg-[#1a212b] text-[#c7bca7] hover:text-white'
                  }`}
                >
                  Flechas Clásico
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. VICTORY / DEFEAT OUTCOME MODAL (Compact Landscape + Always-Visible Actions!)
// ============================================================================

interface OutcomeModalProps {
  stats: RunStats;
  onRetryDay: () => void;
  onRetry: () => void;
  onNextBiome: (nextId: BiomeId) => void;
  onOpenArmory: () => void;
  onReturnTitle: () => void;
}

export function OutcomeModal({
  stats,
  onRetryDay,
  onRetry,
  onNextBiome,
  onOpenArmory,
  onReturnTitle,
}: OutcomeModalProps) {
  const currentIdx = BIOME_ORDER.indexOf(stats.biomeId);
  const nextBiomeId = currentIdx >= 0 && currentIdx < BIOME_ORDER.length - 1 ? BIOME_ORDER[currentIdx + 1] : null;
  const mins = Math.floor(stats.elapsedSeconds / 60);
  const secs = String(stats.elapsedSeconds % 60).padStart(2, '0');

  return (
    <div
      data-modal-open="true"
      data-testid="outcome-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={stats.victory ? 'Victoria' : 'Derrota'}
    >
      <div className="goh-panel w-full max-w-xl max-h-[94dvh] flex flex-col overflow-hidden rounded-xl text-[#f4eee1]">
        {/* Compact Horizontal Header (saves 90px of vertical height on landscape phone!) */}
        <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 sm:px-5 sm:py-3.5 border-b border-[#d6b370]/25 bg-[#121720]">
          <div
            className={`flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border shrink-0 ${
              stats.victory
                ? 'bg-[#c88d2c]/20 border-[#f0c76e] text-[#f5c84c]'
                : 'bg-[#ef4444]/15 border-[#f87171]/60 text-[#f87171]'
            }`}
          >
            {stats.victory ? <Trophy className="w-5 h-5 sm:w-6 sm:h-6" /> : <Skull className="w-5 h-5 sm:w-6 sm:h-6" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg sm:text-2xl font-extrabold text-[#fbf5e8] leading-tight truncate">
              {stats.victory ? '¡Victoria del Bastión!' : 'El Castillo Ha Caído'}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#c7bca7] truncate">
              {stats.biomeName} · {DIFFICULTIES[stats.difficulty].name}
              {stats.isInfinite ? ' · Infinito' : ''} · {mins}:{secs}
            </p>
          </div>
        </div>

        {/* Scrollable Middle: Tip + Quantitative Stats Strip */}
        <div className="flex-1 overflow-y-auto px-4 py-2.5 sm:px-5 sm:py-3.5 space-y-2.5">
          {!stats.victory && (
            <p className="text-[11px] sm:text-xs text-[#93c5fd] leading-snug">
              Reintenta el <strong>Día {stats.retryDayNumber}</strong> exactamente como lo empezaste, o mejora tu equipo
              en la Armería antes de volver.
            </p>
          )}

          {/* Compact 3-col (6-col on wide landscape) Stats Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
            <div className="rounded-lg bg-[#11151b] border border-white/10 p-2 text-center">
              <div className="text-[10px] text-[#a99f8d]">Días</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#fbf5e8]">
                {stats.isInfinite || stats.nightsSurvived >= stats.totalNights
                  ? stats.nightsSurvived
                  : `${stats.nightsSurvived}/${stats.totalNights}`}
              </div>
            </div>
            <div className="rounded-lg bg-[#11151b] border border-white/10 p-2 text-center">
              <div className="text-[10px] text-[#a99f8d]">Enemigos</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#fbf5e8]">{stats.enemiesDefeated}</div>
            </div>
            <div className="rounded-lg bg-[#11151b] border border-white/10 p-2 text-center">
              <div className="text-[10px] text-[#a99f8d]">Misiones</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#93c5fd]">
                {stats.missionsCompleted}/{getMissions(stats.biomeId).length}
              </div>
            </div>
            <div className="rounded-lg bg-[#11151b] border border-white/10 p-2 text-center">
              <div className="text-[10px] text-[#a99f8d]">Cofres</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#fde047]">{stats.chestsOpened}</div>
            </div>
            <div className="rounded-lg bg-[#11151b] border border-[#d6b370]/35 p-2 text-center">
              <div className="text-[10px] text-[#f0c76e]">Coronas</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#f5c84c]">+{stats.crownsEarned}</div>
            </div>
            <div className="rounded-lg bg-[#11151b] border border-white/10 p-2 text-center">
              <div className="text-[10px] text-[#a99f8d]">Castillo</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-[#86efac]">
                {stats.castleHpPercent}%
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Always-Visible Action Footer */}
        <div className="shrink-0 px-4 py-2.5 sm:px-5 sm:py-3.5 border-t border-white/10 bg-[#0e131b] space-y-2">
          {!stats.victory ? (
            <button
              type="button"
              data-start="true"
              data-testid="retry-day-btn"
              onClick={onRetryDay}
              className="goh-btn-primary w-full rounded-lg px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Reintentar Día {stats.retryDayNumber}</span>
            </button>
          ) : nextBiomeId && !stats.isInfinite ? (
            <button
              type="button"
              data-start="true"
              onClick={() => onNextBiome(nextBiomeId)}
              className="goh-btn-primary w-full rounded-lg px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Siguiente Bioma</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRetry}
              className="goh-btn-primary w-full rounded-lg px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Jugar {stats.biomeName} de nuevo</span>
            </button>
          )}

          <div className={`grid gap-1.5 sm:gap-2 ${!stats.victory ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {!stats.victory && (
              <button
                type="button"
                onClick={onRetry}
                className="goh-btn-secondary rounded-lg px-2.5 py-2 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <span className="truncate">Día 1</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenArmory}
              className="goh-btn-secondary rounded-lg px-2.5 py-2 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-[#f5c84c] shrink-0" aria-hidden="true" />
              <span className="truncate">Armería</span>
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="goh-btn-secondary rounded-lg px-2.5 py-2 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#b8ae9c] shrink-0" aria-hidden="true" />
              <span className="truncate">Menú</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
