import { useEffect, useState } from 'react';
import { BookOpen, Compass, Crown, Flame, FolderOpen, HelpCircle, Infinity as InfinityIcon, Keyboard, Music, Play, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTIES } from '../game/config';
import { COMMANDERS } from '../game/phase4Data';
import { getControlKeyLabels } from '../game/rules';
import type { DifficultyId, SaveData, SavedRunSummary } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  save: SaveData;
  savedRunSummary: SavedRunSummary | null;
  muted: boolean;
  musicMuted: boolean;
  onContinueRun: () => void;
  onOpenSaves: () => void;
  onQuickPlay: () => void;
  onOpenCommanders: () => void;
  onOpenBiomes: () => void;
  onOpenArmory: () => void;
  onStartInfinite: () => void;
  onOpenControls: () => void;
  onOpenCodex: () => void;
  onOpenIntro: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onChangeDifficulty: (diff: DifficultyId) => void;
}

export function TitleScreen({
  save,
  savedRunSummary,
  muted,
  musicMuted,
  onContinueRun,
  onOpenSaves,
  onQuickPlay,
  onOpenCommanders,
  onOpenBiomes,
  onOpenArmory,
  onStartInfinite,
  onOpenControls,
  onOpenCodex,
  onOpenIntro,
  onToggleMute,
  onToggleMusic,
  onChangeDifficulty,
}: TitleScreenProps) {
  const activeDiff = save.settings.difficulty;
  const activeCommander = COMMANDERS[save.settings.commanderId] ?? COMMANDERS.aldric;
  const kl = getControlKeyLabels(save.settings.controlScheme ?? 'wasd');

  const [isCompactLandscape, setIsCompactLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight < 540 && window.innerWidth > window.innerHeight : false,
  );

  useEffect(() => {
    const checkLayout = () => {
      setIsCompactLandscape(window.innerHeight < 540 && window.innerWidth > window.innerHeight);
    };
    checkLayout();
    window.addEventListener('resize', checkLayout);
    window.addEventListener('orientationchange', checkLayout);
    return () => {
      window.removeEventListener('resize', checkLayout);
      window.removeEventListener('orientationchange', checkLayout);
    };
  }, []);

  const topUtilityBar = (
    <div className="relative flex flex-nowrap items-center justify-end gap-1 sm:gap-2 shrink-0">
      <PWAInstallButton variant="header" />
      <button
        type="button"
        data-testid="title-intro-btn"
        onClick={onOpenIntro}
        aria-label="¿De qué trata el juego? Cómo jugar"
        className={`goh-btn-secondary pointer-events-auto flex items-center gap-1 rounded-lg text-xs font-bold text-[#93c5fd] cursor-pointer whitespace-nowrap ${
          isCompactLandscape ? 'h-8 px-2 text-[11px]' : 'h-8 sm:h-10 px-2 sm:px-3'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#60a5fa]" aria-hidden="true" />
        <span>Cómo jugar</span>
      </button>
      <button
        type="button"
        data-testid="title-codex-btn"
        onClick={onOpenCodex}
        aria-label="Abrir Guía Rápida y Códice (Tecla G)"
        className={`goh-btn-secondary pointer-events-auto flex items-center gap-1 rounded-lg text-xs font-bold text-[#fde68a] cursor-pointer whitespace-nowrap ${
          isCompactLandscape ? 'h-8 px-2 text-[11px]' : 'h-8 sm:h-10 px-2.5 sm:px-3'
        }`}
      >
        <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#f0c76e]" aria-hidden="true" />
        <span>Guía</span>
        {!isCompactLandscape && <span className="hidden sm:inline">[G]</span>}
      </button>
      <div
        className={`goh-panel-soft pointer-events-auto flex items-center gap-1 rounded-lg ${
          isCompactLandscape ? 'h-8 px-2 text-xs' : 'h-8 sm:h-10 px-2.5 sm:px-3.5 text-xs sm:text-sm'
        }`}
      >
        <Crown className="w-3.5 h-3.5 shrink-0 text-[#f5c84c]" aria-hidden="true" />
        <span className="font-mono-num font-bold text-[#f7e5b7]">{save.crowns}</span>
        {!isCompactLandscape && <span className="hidden sm:inline text-xs text-[#b8ae9c]">Coronas</span>}
      </div>
      <button
        type="button"
        data-testid="title-music-btn"
        onClick={onToggleMusic}
        aria-label={musicMuted ? 'Activar música' : 'Silenciar música'}
        title={musicMuted ? 'Activar música adaptativa' : 'Silenciar música adaptativa'}
        className={`goh-btn-secondary pointer-events-auto flex items-center justify-center rounded-lg cursor-pointer shrink-0 ${
          isCompactLandscape ? 'h-8 w-8' : 'h-8 w-8 sm:h-10 sm:w-10'
        }`}
      >
        <Music className={`w-3.5 h-3.5 ${musicMuted ? 'text-[#f87171]' : 'text-[#f3d286]'}`} />
      </button>
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
        className={`goh-btn-secondary pointer-events-auto flex items-center justify-center rounded-lg cursor-pointer shrink-0 ${
          isCompactLandscape ? 'h-8 w-8' : 'h-8 w-8 sm:h-10 sm:w-10'
        }`}
      >
        {muted ? (
          <VolumeX className="w-3.5 h-3.5 text-[#f87171]" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-[#f3d286]" />
        )}
      </button>
    </div>
  );

  // =========================================================================
  // COMPACT MOBILE LANDSCAPE LAYOUT (Zero vertical scroll, 3D Castle framed!)
  // =========================================================================
  if (isCompactLandscape) {
    return (
      <div
        data-testid="title-screen-landscape"
        className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between overflow-hidden"
        style={{
          paddingTop: 'max(0.6rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.6rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.85rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.85rem, env(safe-area-inset-right))',
        }}
      >
        {/* Soft bottom & top edge gradients keeping center 3D castle clear */}
        <div
          className="fixed inset-x-0 bottom-0 h-[170px] pointer-events-none"
          style={{
            background: 'linear-gradient(0deg, rgba(10, 14, 20, 0.86) 0%, rgba(10, 14, 20, 0.42) 55%, rgba(10, 14, 20, 0) 100%)',
          }}
        />
        <div
          className="fixed inset-x-0 top-0 h-[96px] pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, rgba(10, 14, 20, 0.72) 0%, rgba(10, 14, 20, 0) 100%)',
          }}
        />

        {/* TOP BAR: Compact GOH Title Lockup (Left) + Utility Icons (Right) */}
        <div className="relative flex items-center justify-between gap-2 min-w-0">
          <div className="pointer-events-none flex items-center gap-1.5 min-w-0">
            <svg viewBox="0 0 112 48" className="w-9 h-6 shrink-0 overflow-visible" aria-hidden="true">
              <path d="M22 38 A22 22 0 0 1 66 38" fill="#e5a93c" fillOpacity="0.28" stroke="#fde68a" strokeWidth="1.8" />
              <path
                d="M12 42 L12 28 L20 28 L20 33 L28 33 L28 21 L37 21 L37 27 L44 27 L44 16 L58 16 L58 27 L65 27 L65 21 L74 21 L74 33 L82 33 L82 28 L90 28 L90 42 Z"
                fill="#141b24"
                stroke="#f5c84c"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path d="M46 42 L46 33 A5 5 0 0 1 56 33 L56 42 Z" fill="#f5c84c" />
            </svg>
            <div className="flex items-baseline gap-1.5 min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[0.12em] text-transparent bg-clip-text bg-gradient-to-b from-[#fff9e6] via-[#f6cf77] to-[#c78624] leading-none drop-shadow-[0_3px_8px_rgba(0,0,0,0.85)] shrink-0">
                GOH
              </h1>
              <span className="hidden md:inline font-display text-[10px] font-bold tracking-[0.16em] text-[#f5e7c6] hud-text-stroke uppercase whitespace-nowrap truncate">
                GUARDIANS OF THE HOLD
              </span>
              <span data-testid="app-version" className="font-mono-num text-[9px] text-[#f5e7c6]/60 whitespace-nowrap">
                v{__APP_VERSION__}
              </span>
            </div>
          </div>
          {topUtilityBar}
        </div>

        {/* BOTTOM DUAL-PANEL DOCK: Commander & Difficulty (Left) | Play & Modes (Right) */}
        <div className="relative flex items-end justify-between gap-3 pointer-events-none">
          {/* LEFT PANEL: Commander + Difficulty */}
          <div className="pointer-events-auto flex flex-col gap-1.5 w-[238px] max-w-[44vw]">
            <div
              data-testid="active-commander-card"
              className="rounded-lg bg-[#11161ee8] border border-[#d6b370]/35 px-2.5 py-1.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-wider flex items-center gap-1" style={{ color: activeCommander.accentColor }}>
                  <Sparkles className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{activeCommander.roleTag}</span>
                </div>
                <div className="text-[11px] font-bold text-[#fbf5e8] truncate">{activeCommander.name}</div>
              </div>
              <button
                type="button"
                data-testid="open-commanders-btn"
                onClick={onOpenCommanders}
                className="goh-btn-secondary rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
              >
                Cambiar (5)
              </button>
            </div>

            <div className="rounded-lg bg-[#11161ee8] border border-[#d6b370]/30 p-1.5">
              <div className="grid grid-cols-2 gap-1">
                {(['normal', 'hard'] as DifficultyId[]).map((diffId) => {
                  const selected = activeDiff === diffId;
                  return (
                    <button
                      key={diffId}
                      type="button"
                      data-difficulty={diffId}
                      onClick={() => onChangeDifficulty(diffId)}
                      className={`rounded-md px-2 py-1 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        selected
                          ? diffId === 'hard'
                            ? 'bg-[#b91c1c] text-white border border-[#fca5a5]/50'
                            : 'bg-[#c88d2c] text-[#161108]'
                          : 'bg-[#1a212b] text-[#c7bca7]'
                      }`}
                    >
                      {diffId === 'hard' && <Flame className="w-3 h-3" aria-hidden="true" />}
                      <span>{DIFFICULTIES[diffId].name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Continue/Play CTA + 2x2 Action Grid */}
          <div className="pointer-events-auto flex flex-col gap-1.5 w-[276px] max-w-[50vw]">
            <div className={`grid gap-1.5 ${savedRunSummary ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {savedRunSummary && (
                <button
                  type="button"
                  data-testid="continue-run-btn"
                  onClick={onContinueRun}
                  className="rounded-lg px-3 py-2 text-left bg-[#065f46] hover:bg-[#047857] border border-[#34d399]/75 text-[#ecfdf5] shadow-lg flex items-center justify-between gap-1.5 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-display text-xs font-bold truncate">Continuar · D{savedRunSummary.night}</div>
                    <div className="text-[9px] text-[#a7f3d0] truncate">{savedRunSummary.gold} Oro</div>
                  </div>
                  <Play className="w-4 h-4 text-[#6ee7b7] shrink-0" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                data-start="true"
                onClick={onQuickPlay}
                className="goh-btn-primary rounded-lg px-3.5 py-2 text-left font-display text-xs font-bold tracking-wide flex items-center justify-between gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span className="truncate">{savedRunSummary ? 'Nueva Partida' : 'Jugar — Isla Esmeralda'}</span>
                <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="open-saves-btn"
                onClick={onOpenSaves}
                className="goh-btn-secondary col-span-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <span>Partidas guardadas</span>
              </button>
              <button
                type="button"
                onClick={onOpenBiomes}
                className="goh-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <span>Biomas (3)</span>
              </button>
              <button
                type="button"
                onClick={onOpenArmory}
                className="goh-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <span>Armería</span>
              </button>
              <button
                type="button"
                onClick={onStartInfinite}
                className="goh-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <InfinityIcon className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <span>Infinito</span>
              </button>
              <button
                type="button"
                onClick={onOpenControls}
                className="goh-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Keyboard className="w-3.5 h-3.5 text-[#f0c76e] shrink-0" aria-hidden="true" />
                <span>Controles</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DESKTOP & PORTRAIT MOBILE LAYOUT
  // =========================================================================
  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6 md:p-10 overflow-y-auto"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Subtle left-edge contrast scrim leaving right 65% 3D island completely clear */}
      <div
        className="fixed inset-y-0 left-0 w-[540px] max-w-[88vw] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(10, 14, 20, 0.82) 0%, rgba(10, 14, 20, 0.48) 58%, rgba(10, 14, 20, 0) 100%)',
        }}
      />

      {/* Top-Right Compact Install, Guide, Music, Audio & Crowns bar */}
      {topUtilityBar}

      {/* Left-Third Asymmetric Title Lockup & Menu Actions */}
      <div className="relative my-auto max-w-[420px] pointer-events-auto py-2">
        <div className="mb-3 sm:mb-5">
          {/* Bespoke inline SVG Sunrise Fortress Crest */}
          <svg viewBox="0 0 280 58" className="w-48 sm:w-60 h-10 sm:h-12 mb-1 overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="gohCrestGold" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="55%" stopColor="#e5a93c" />
                <stop offset="100%" stopColor="#b4751c" />
              </linearGradient>
            </defs>
            <path
              d="M40 40 A26 26 0 0 1 92 40"
              fill="#e5a93c"
              fillOpacity="0.26"
              stroke="#fde68a"
              strokeWidth="1.6"
            />
            <line x1="66" y1="5" x2="66" y2="13" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
            <line x1="44" y1="11" x2="50" y2="18" stroke="#f2c464" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="88" y1="11" x2="82" y2="18" stroke="#f2c464" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="31" y1="24" x2="39" y2="28" stroke="#f2c464" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="101" y1="24" x2="93" y2="28" stroke="#f2c464" strokeWidth="1.4" strokeLinecap="round" />
            <path
              d="M24 44 L24 29 L33 29 L33 34 L41 34 L41 22 L51 22 L51 28 L58 28 L58 17 L74 17 L74 28 L81 28 L81 22 L91 22 L91 34 L99 34 L99 29 L108 29 L108 44 Z"
              fill="#141b24"
              stroke="url(#gohCrestGold)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M61 44 L61 35 A5 5 0 0 1 71 35 L71 44 Z" fill="#f5c84c" />
            <line x1="118" y1="34" x2="272" y2="34" stroke="#d8ab54" strokeOpacity="0.72" strokeWidth="1.4" />
            <polygon points="118,29 124,34 118,39 112,34" fill="#fde68a" />
            <polygon points="272,31 276,34 272,37 268,34" fill="#d8ab54" />
          </svg>

          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-b from-[#fff9e6] via-[#f6cf77] to-[#c78624] leading-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
              GOH
            </h1>
            <span className="hidden sm:inline-block rounded border border-[#d6b370]/45 bg-[#11161ee0] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#f0c76e]">
              3D Tactical
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-2 max-w-[320px]">
            <span className="h-[1px] w-5 bg-[#d6b370]/70 shrink-0" aria-hidden="true" />
            <span className="font-display text-xs sm:text-sm font-bold tracking-[0.24em] text-[#f5e7c6] hud-text-stroke uppercase whitespace-nowrap">
              GUARDIANS OF THE HOLD
            </span>
            <span className="h-[1px] flex-1 bg-gradient-to-r from-[#d6b370]/70 to-transparent" aria-hidden="true" />
          </div>
          <div data-testid="app-version" className="mt-1 font-mono-num text-[10px] text-[#f5e7c6]/60">
            v{__APP_VERSION__}
          </div>

          <p className="mt-2 sm:mt-2.5 text-xs sm:text-sm text-[#f0e6d2] hud-text-stroke max-w-[38ch] leading-relaxed">
            Construye tu fortaleza donde elijas, comanda infantería, arqueros, caballería y bestias, y defiende el bastión en 3 biomas.
          </p>
        </div>

        {/* Active Commander Card (5 Playable Hero Classes) */}
        <div
          data-testid="active-commander-card"
          className="mb-2 w-full max-w-[320px] rounded-lg bg-[#11161ee6] border border-[#d6b370]/35 px-3 py-2 flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1" style={{ color: activeCommander.accentColor }}>
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">Comandante · {activeCommander.roleTag}</span>
            </div>
            <div className="text-xs font-bold text-[#fbf5e8] truncate mt-0.5">{activeCommander.name}</div>
            <div className="text-[10px] text-[#cbd5e1] truncate">{activeCommander.passiveLabel}</div>
          </div>
          <button
            type="button"
            data-testid="open-commanders-btn"
            onClick={onOpenCommanders}
            className="goh-btn-secondary rounded-md px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0"
          >
            Cambiar (5)
          </button>
        </div>

        {/* Difficulty Selector (Normal / Difícil) */}
        <div className="mb-2.5 w-full max-w-[320px] rounded-lg bg-[#11161ee6] border border-[#d6b370]/30 p-2">
          <div className="grid grid-cols-2 gap-1.5">
            {(['normal', 'hard'] as DifficultyId[]).map((diffId) => {
              const selected = activeDiff === diffId;
              return (
                <button
                  key={diffId}
                  type="button"
                  data-difficulty={diffId}
                  onClick={() => onChangeDifficulty(diffId)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    selected
                      ? diffId === 'hard'
                        ? 'bg-[#b91c1c] text-white border border-[#fca5a5]/50'
                        : 'bg-[#c88d2c] text-[#161108]'
                      : 'bg-[#1a212b] text-[#c7bca7] hover:text-white'
                  }`}
                >
                  {diffId === 'hard' && <Flame className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{DIFFICULTIES[diffId].name}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-1 px-1 text-[10px] sm:text-[11px] text-[#d6cbb8] leading-snug">
            {DIFFICULTIES[activeDiff].description}
          </div>
        </div>

        {/* Clean Action Stack */}
        <div className="flex flex-col gap-2 w-full max-w-[320px]">
          {savedRunSummary && (
            <button
              type="button"
              data-testid="continue-run-btn"
              onClick={onContinueRun}
              className="w-full rounded-lg px-4 py-3 text-left bg-[#065f46] hover:bg-[#047857] border border-[#34d399]/75 text-[#ecfdf5] shadow-lg flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold tracking-wide truncate">
                  Continuar · Día {savedRunSummary.night}
                </div>
                <div className="text-[11px] text-[#a7f3d0] truncate">
                  {savedRunSummary.biomeName} · {savedRunSummary.isInfinite ? 'Infinito' : DIFFICULTIES[savedRunSummary.difficulty].name} · {savedRunSummary.gold} Oro
                  {savedRunSummary.pendingCrowns > 0 ? ` · +${savedRunSummary.pendingCrowns} Cor.` : ''}
                </div>
              </div>
              <Play className="w-5 h-5 text-[#6ee7b7] shrink-0" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            data-start="true"
            onClick={onQuickPlay}
            className="goh-btn-primary w-full rounded-lg px-4 py-3 text-left font-display text-sm sm:text-base font-bold tracking-wide flex items-center justify-between gap-2 cursor-pointer whitespace-nowrap"
          >
            <span>{savedRunSummary ? 'Nueva Partida' : 'Jugar — Isla Esmeralda'}</span>
            <Shield className="w-5 h-5 shrink-0" aria-hidden="true" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="open-saves-btn"
              onClick={onOpenSaves}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span>Partidas</span>
            </button>
            <button
              type="button"
              onClick={onOpenBiomes}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span>Biomas (3)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenArmory}
            className="goh-btn-secondary w-full rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer whitespace-nowrap"
          >
            <span>Armería y Mejoras (T)</span>
            <Crown className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onStartInfinite}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <InfinityIcon className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span>Modo Infinito</span>
            </button>

            <button
              type="button"
              onClick={onOpenControls}
              className="goh-btn-secondary rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-4 h-4 text-[#f0c76e] shrink-0" aria-hidden="true" />
              <span>Controles</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Flat Control Hint (Desktop only) */}
      <div className="relative hidden md:flex flex-wrap items-center justify-between gap-2 text-xs text-[#f3ead8]">
        <span className="rounded-md bg-[#0e131b]/88 px-3 py-1.5 border border-[#d6b370]/24">
          {kl.summaryLine}
        </span>
        {save.bestInfiniteNight > 0 && (
          <span className="font-mono-num rounded-md bg-[#0e131b]/88 px-3 py-1.5 border border-[#d6b370]/24 text-[#f3d286]">
            Récord Infinito: Día {save.bestInfiniteNight}
          </span>
        )}
      </div>
    </div>
  );
}
