import { getMissions } from './config';
import type { BiomeId, DayNightPhase, MissionDefinition, MissionStep, Vec2, WorldZoneLocation } from './types';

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

// Distancia al cofre desde la que se da por cumplido el paso de llegar al lugar.
export const MISSION_REACH = 32;

export function isAtMission(
  mission: MissionDefinition,
  location: WorldZoneLocation,
  hero: Vec2,
  chests: MissionPlaces['chests'],
): boolean {
  if (location.kind === 'cave') return location.caveId === mission.targetId;
  if (location.kind === 'island') return location.islandId === mission.targetId;
  const chest = chests.find((c) => c.id === mission.targetId);
  return !!chest && Math.hypot(hero.x - chest.pos.x, hero.z - chest.pos.z) <= MISSION_REACH;
}

export interface MissionProgress {
  completed: boolean;
  reached: boolean;
  guardiansLeft: number;
  chestsOpened: number;
  chestsTotal: number;
}

// Pasos que ve el jugador: llegar, vencer a los guardianes y abrir lo que protegen.
export function missionSteps(mission: MissionDefinition, glide: boolean, p: MissionProgress): MissionStep[] {
  const place = mission.locationLabel.split(' · ').pop();
  const arrive =
    mission.targetKind === 'island_clear'
      ? `${glide ? 'Planea' : 'Zarpa'} hacia la ${place}`
      : mission.targetKind === 'cave_clear'
        ? `Entra a la cueva (${place})`
        : `Ve a ${mission.locationLabel}`;
  const opened = p.completed || (p.chestsTotal > 0 && p.chestsOpened >= p.chestsTotal);
  const beaten = p.completed || p.guardiansLeft === 0;
  return [
    { text: arrive, done: p.completed || p.reached },
    { text: beaten ? 'Vence a los guardianes' : `Vence a los guardianes (quedan ${p.guardiansLeft})`, done: beaten },
    {
      text: p.chestsTotal > 1 ? `Abre los cofres (${p.completed ? p.chestsTotal : p.chestsOpened} de ${p.chestsTotal})` : 'Abre el cofre',
      done: opened,
    },
  ];
}

// Al amanecer las coronas ya se cobraron y con el castillo enemigo caído ya se ganó: ahí no se repite.
export function canRepeatDay(phase: DayNightPhase, hasCheckpoint: boolean, castleDown: boolean): boolean {
  return hasCheckpoint && phase !== 'dawn' && !castleDown;
}
