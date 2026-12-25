import { useEffect, useRef } from 'react';
import { BIOMES } from '../game/config';
import type { MinimapSnapshot } from '../game/types';

interface MinimapCanvasProps {
  data: MinimapSnapshot | null;
  compact?: boolean;
}

export function MinimapCanvas({ data, compact = false }: MinimapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = (half - 10) / (data.islandRadius + 4);
    const biome = BIOMES[data.biomeId];
    const toPx = (wx: number) => half + (wx - data.centerX) * scale;
    const toPy = (wz: number) => half + (wz - data.centerZ) * scale;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 3, 0, Math.PI * 2);
    ctx.clip();

    if (data.locationKind === 'cave') {
      // Underground cavern map backdrop
      ctx.fillStyle = '#0d111a';
      ctx.fillRect(0, 0, size, size);

      if (data.caveMap) {
        // Salas y pasillos de la cueva, centrados en el héroe
        const { chambers, tunnels } = data.caveMap;
        const drawShapes = (extra: number, color: string) => {
          ctx.strokeStyle = color;
          ctx.fillStyle = color;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const t of tunnels) {
            ctx.lineWidth = t.width * scale + extra * 2;
            ctx.beginPath();
            t.pts.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(toPx(pt.x), toPy(pt.z));
              else ctx.lineTo(toPx(pt.x), toPy(pt.z));
            });
            ctx.stroke();
          }
          ctx.lineWidth = extra * 2;
          for (const poly of chambers) {
            ctx.beginPath();
            poly.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(toPx(pt.x), toPy(pt.z));
              else ctx.lineTo(toPx(pt.x), toPy(pt.z));
            });
            ctx.closePath();
            ctx.fill();
            if (extra > 0) ctx.stroke();
          }
        };
        drawShapes(1.2, '#5eead4');
        drawShapes(0, '#242b38');
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';
      } else {
        ctx.beginPath();
        ctx.arc(half, half, (data.islandRadius - 1) * scale, 0, Math.PI * 2);
        ctx.fillStyle = '#242b38';
        ctx.fill();
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    } else {
      // Water / Ice / Lava backdrop
      ctx.fillStyle = biome.palette.minimapWater;
      ctx.fillRect(0, 0, size, size);

      // Costa real del mapa (sigue al héroe) o silueta clásica centrada
      ctx.beginPath();
      if (data.coast && data.coast.length > 2) {
        data.coast.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(toPx(pt.x), toPy(pt.z));
          else ctx.lineTo(toPx(pt.x), toPy(pt.z));
        });
      } else {
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const ang = (i / steps) * Math.PI * 2;
          const noise =
            data.locationKind === 'main'
              ? Math.sin(ang * 3 + 0.5) * 2.4 + Math.cos(ang * 5 - 1.1) * 1.6
              : Math.sin(ang * 4) * 1.1;
          const r = (data.islandRadius + noise) * scale;
          const px = half + Math.cos(ang) * r;
          const py = half + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      ctx.fillStyle = biome.palette.minimapLand;
      ctx.fill();

      // Fiordos y ríos de lava que entran en la isla, y los puentes que los cruzan
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const w of data.waterways ?? []) {
        ctx.beginPath();
        w.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(toPx(pt.x), toPy(pt.z));
          else ctx.lineTo(toPx(pt.x), toPy(pt.z));
        });
        ctx.strokeStyle = biome.palette.minimapWater;
        ctx.lineWidth = w.width * scale;
        ctx.stroke();
      }
      for (const w of data.lavaways ?? []) {
        ctx.beginPath();
        w.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(toPx(pt.x), toPy(pt.z));
          else ctx.lineTo(toPx(pt.x), toPy(pt.z));
        });
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = w.width * scale;
        ctx.stroke();
      }
      if (data.lavaLake) {
        ctx.beginPath();
        ctx.arc(toPx(data.lavaLake.x), toPy(data.lavaLake.z), data.lavaLake.radius * scale, 0, Math.PI * 2);
        ctx.fillStyle = '#f97316';
        ctx.fill();
      }
      for (const b of data.bridges ?? []) {
        ctx.beginPath();
        ctx.moveTo(toPx(b.a.x), toPy(b.a.z));
        ctx.lineTo(toPx(b.b.x), toPy(b.b.z));
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = Math.max(2, b.width * scale);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';

      if (data.locationKind === 'main') {
        // Los anillos y la plaza se miden desde el castillo (0,0)
        const castleX = toPx(0);
        const castleY = toPy(0);
        ctx.beginPath();
        ctx.arc(castleX, castleY, 38 * scale, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 245, 220, 0.14)';
        ctx.fill();

        // Concentric Risk Zone boundary rings (Frontier / Wilds / Darklands)
        if (data.dangerRings && data.dangerRings.length > 0) {
          const ringColors = [
            'rgba(250, 204, 21, 0.52)',
            'rgba(249, 115, 22, 0.56)',
            'rgba(239, 68, 68, 0.62)',
          ];
          ctx.lineWidth = 1.1;
          ctx.setLineDash([3, 3]);
          data.dangerRings.forEach((ringR, idx) => {
            ctx.beginPath();
            ctx.arc(castleX, castleY, ringR * scale, 0, Math.PI * 2);
            ctx.strokeStyle = ringColors[idx] ?? 'rgba(239, 68, 68, 0.5)';
            ctx.stroke();
          });
          ctx.setLineDash([]);
        }

        if (data.fortress) {
          const f = data.fortress;
          const fx = toPx(f.x - f.width / 2);
          const fy = toPy(f.z - f.depth / 2);
          ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
          ctx.strokeStyle = '#fca5a5';
          ctx.lineWidth = 1.3;
          ctx.fillRect(fx, fy, f.width * scale, f.depth * scale);
          ctx.strokeRect(fx, fy, f.width * scale, f.depth * scale);
          // Hasta dónde alcanzan los arqueros de las murallas
          const reach = f.archerRange * scale;
          ctx.beginPath();
          ctx.roundRect(fx - reach, fy - reach, f.width * scale + reach * 2, f.depth * scale + reach * 2, reach);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.8)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    // Active invasion red warning paths during Day on Main Island
    if (data.activePaths.length > 0) {
      ctx.strokeStyle = 'rgba(255, 68, 68, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      for (const path of data.activePaths) {
        ctx.beginPath();
        path.forEach((pt, idx) => {
          const px = toPx(pt.x);
          const py = toPy(pt.z);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Draw entities
    for (const ent of data.entities) {
      const px = toPx(ent.x);
      const py = toPy(ent.z);

      if (ent.kind === 'castle') {
        ctx.fillStyle = '#f5c84c';
        ctx.strokeStyle = '#1b1407';
        ctx.lineWidth = 1.5;
        ctx.fillRect(px - 5, py - 5, 10, 10);
        ctx.strokeRect(px - 5, py - 5, 10, 10);
      } else if (ent.kind === 'foundation') {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ent.kind === 'economy') {
        ctx.fillStyle = '#fde047';
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      } else if (ent.kind === 'defense') {
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      } else if (ent.kind === 'soldier') {
        ctx.fillStyle = '#93c5fd';
        ctx.beginPath();
        ctx.arc(px, py, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'cave') {
        if (data.locationKind === 'cave') {
          ctx.fillStyle = '#34d399';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#2dd4bf';
          ctx.strokeStyle = '#042f2e';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py - 4.5);
          ctx.lineTo(px + 4, py);
          ctx.lineTo(px, py + 4.5);
          ctx.lineTo(px - 4, py);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (ent.kind === 'dock') {
        ctx.fillStyle = '#d97706';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.1;
        ctx.fillRect(px - 3.5, py - 3.5, 7, 7);
        ctx.strokeRect(px - 3.5, py - 3.5, 7, 7);
      } else if (ent.kind === 'chest') {
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.kind === 'boss_chest') {
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, py - 5.2);
        ctx.lineTo(px + 5.2, py);
        ctx.lineTo(px, py + 5.2);
        ctx.lineTo(px - 5.2, py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (ent.kind === 'resource') {
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.arc(px, py, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'portal') {
        ctx.fillStyle = '#a855f7';
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (ent.kind === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'boss') {
        ctx.fillStyle = '#ff1f44';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Draw Tactical Hold Position Flag marker if active
    if (data.holdFlag) {
      const fx = toPx(data.holdFlag.x);
      const fy = toPy(data.holdFlag.z);
      ctx.save();
      ctx.beginPath();
      ctx.arc(fx, fy, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(fx, fy - 5);
      ctx.lineTo(fx + 5, fy - 2.5);
      ctx.lineTo(fx, fy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Destino de la misión de hoy; si está lejos se pega al borde, en su dirección
    if (data.missionTarget) {
      const dx = toPx(data.missionTarget.x) - half;
      const dy = toPy(data.missionTarget.z) - half;
      const reach = Math.max(1, Math.hypot(dx, dy) / (half - 12));
      const mx = half + dx / reach;
      const my = half + dy / reach;
      ctx.beginPath();
      ctx.arc(mx, my, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#1b1407';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#1b1407';
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', mx, my + 4);
    }

    // Draw Hero marker on top
    const hero = data.entities.find((e) => e.kind === 'hero');
    if (hero) {
      const hx = toPx(hero.x);
      const hy = toPy(hero.z);
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(-data.heroYaw + Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(4.2, 4.2);
      ctx.lineTo(0, 2);
      ctx.lineTo(-4.2, 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Outer bronze compass ring
    ctx.beginPath();
    ctx.arc(half, half, half - 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = data.locationKind === 'cave' ? 'rgba(94, 234, 212, 0.78)' : 'rgba(218, 178, 102, 0.78)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#f3d286';
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', half, 13);
  }, [data]);

  const locKind = data?.locationKind ?? 'main';

  return (
    <div className="relative flex flex-col items-center pointer-events-auto" aria-label="Minimapa táctico">
      <canvas
        ref={canvasRef}
        width={156}
        height={156}
        data-testid="minimap-canvas"
        className={`rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.55)] bg-[#10151c] ${
          compact ? 'w-[84px] h-[84px]' : 'w-[156px] h-[156px]'
        }`}
      />
      {!compact && (
        <div className="mt-1.5 flex items-center gap-1.5 rounded-md bg-[#0e131b]/88 border border-[#d6b370]/24 px-2.5 py-0.5 text-[10px] text-[#e6dcc9] whitespace-nowrap">
        {locKind === 'cave' ? (
          <>
            <span className="text-[#34d399]">Salida</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#facc15]">Cofres</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f87171]">Jefe</span>
          </>
        ) : locKind === 'island' ? (
          <>
            <span className="text-[#2dd4bf]">Cuevas</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f59e0b]">{data?.biomeId === 'crater' ? 'Portal' : 'Barco'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f87171]">Cofre Jefe</span>
          </>
        ) : (
          <>
            <span className="text-[#2dd4bf]">Cuevas</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f59e0b]">{data?.biomeId === 'crater' ? 'Saliente' : 'Muelle'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f87171]">Cofre Jefe</span>
          </>
        )}
        </div>
      )}
    </div>
  );
}
