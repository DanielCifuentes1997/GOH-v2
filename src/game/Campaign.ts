import { getMissions } from './config';
import type { BiomeId, DayNightPhase, MissionDefinition, MissionOfDayInfo, Vec2 } from './types';

// Campaña por días: cada día trae una misión y la batalla no empieza hasta cumplirla. El modo infinito no la usa.
export interface CampaignDay {
  biomeId: BiomeId;
  night: number;
  isInfinite: boolean;
  completed: ReadonlySet<string>;
}

export function missionOfDay(day: CampaignDay): MissionDefinition | null {
  if (day.isInfinite) return null;
  return getMissions(day.biomeId).find((m) => m.unlockNight === day.night) ?? null;
}

// La misión de hoy si todavía falta por cumplir; mientras tanto no se puede iniciar la batalla.
export function pendingMission(day: CampaignDay): MissionDefinition | null {
  const mission = missionOfDay(day);
  return mission && !day.completed.has(mission.id) ? mission : null;
}

export function canCompleteMission(day: CampaignDay, mission: MissionDefinition): boolean {
  return !day.completed.has(mission.id) && (day.isInfinite || day.night >= mission.unlockNight);
}

// Día en que se puede abrir el cofre de una misión futura; null si no está sellado.
export function sealedChestDay(day: CampaignDay, chestId: string): number | null {
  if (day.isInfinite) return null;
  const mission = getMissions(day.biomeId).find((m) => m.targetKind === 'chest' && m.targetId === chestId);
  return mission && !day.completed.has(mission.id) && day.night < mission.unlockNight ? mission.unlockNight : null;
}

export interface MissionPlaces {
  chests: Array<{ id: string; pos: Vec2 }>;
  caves: Array<{ layout: { id: string }; entrancePos: Vec2 }>;
  mainDockPos: Vec2;
}

// Punto de la isla principal al que hay que ir: el cofre, la entrada de la cueva o el puerto.
export function missionPoint(mission: MissionDefinition, places: MissionPlaces): Vec2 | null {
  let at: Vec2 | undefined;
  if (mission.targetKind === 'island_clear') at = places.mainDockPos;
  else if (mission.targetKind === 'cave_clear') at = places.caves.find((c) => c.layout.id === mission.targetId)?.entrancePos;
  else at = places.chests.find((c) => c.id === mission.targetId)?.pos;
  return at ? { x: at.x, z: at.z } : null;
}

export function buildMissionOfDayInfo(day: CampaignDay, progressText: string): MissionOfDayInfo | null {
  const mission = missionOfDay(day);
  if (!mission) return null;
  return {
    id: mission.id,
    title: mission.title,
    locationLabel: mission.locationLabel,
    progressText,
    completed: day.completed.has(mission.id),
  };
}

// Al amanecer las coronas ya se cobraron y con el castillo enemigo caído ya se ganó: ahí no se repite.
export function canRepeatDay(phase: DayNightPhase, hasCheckpoint: boolean, castleDown: boolean): boolean {
  return hasCheckpoint && phase !== 'dawn' && !castleDown;
}
