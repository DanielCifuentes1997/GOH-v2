// Prueba de humo: abre el build en Edge, juega un recorrido corto y falla si el juego lanza algún error.
import { chromium, type Page } from 'playwright';
import { preview } from 'vite';

const PORT = 4310;
const URL = `http://localhost:${PORT}/`;

const errors: string[] = [];
let step = 'inicio';

function log(message: string): void {
  console.log(`  - ${message}`);
}

async function goldValue(page: Page): Promise<number> {
  const text = await page.getByTestId('gold-count').innerText();
  return Number(text.replace(/\D/g, ''));
}

async function run(page: Page): Promise<void> {
  step = 'pantalla de título';
  // Con el render por software y el equipo cargado la primera carga puede tardar más de un minuto.
  await page.goto(URL, { waitUntil: 'commit', timeout: 120_000 });
  await page.getByText('¡Entendido, a jugar!').click({ timeout: 180_000 });
  await page.getByText('Jugar — Isla Esmeralda').first().click();

  step = 'entrar a la partida';
  await page.getByTestId('gold-count').waitFor({ timeout: 30_000 });
  const startGold = await goldValue(page);
  log(`partida iniciada con ${startGold} de oro`);

  step = 'mover al héroe';
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyS');
  log('héroe movido');

  step = 'interactuar';
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(600);
  if (await page.getByTestId('build-menu-panel').isVisible()) {
    await page.keyboard.press('Escape');
    await page.getByTestId('build-menu-panel').waitFor({ state: 'hidden', timeout: 5_000 });
  }
  log('interacción con E');

  step = 'colocar cimiento';
  const buildMenu = page.getByTestId('build-menu-panel');
  const chooseBuild = async (option: string) => {
    await page.getByTestId('build-btn').click();
    await page.getByTestId(option).click();
  };
  for (let attempt = 0; attempt < 12 && !(await buildMenu.isVisible()); attempt++) {
    if (!(await page.getByTestId('desktop-confirm-placement-btn').isVisible())) {
      await chooseBuild('place-foundation-btn');
    }
    // Si aquí no se puede construir, se mueve el cimiento y se intenta de nuevo.
    const confirm = page.getByTestId('desktop-confirm-placement-btn');
    const tooFar = (await confirm.innerText()).includes('Fuera de la zona');
    if (await confirm.isEnabled()) await confirm.click();
    await page.waitForTimeout(800);
    if (!(await buildMenu.isVisible())) {
      const key = tooFar ? 'KeyW' : 'KeyD';
      await page.keyboard.down(key);
      await page.waitForTimeout(300);
      await page.keyboard.up(key);
    }
  }
  await buildMenu.waitFor({ timeout: 5_000 });
  log('cimiento colocado');

  step = 'construir granja';
  const goldBeforeFarm = await goldValue(page);
  await page.locator('[data-building-btn="farm"]').click();
  await buildMenu.waitFor({ state: 'hidden', timeout: 5_000 });
  const goldAfterFarm = await goldValue(page);
  if (goldAfterFarm >= goldBeforeFarm) throw new Error('el oro no bajó al construir la granja');
  log(`granja construida (${goldBeforeFarm} → ${goldAfterFarm} de oro)`);

  step = 'ratón y teclado sobre el mapa';
  const canvas = page.getByTestId('game-canvas-container').locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('no se encontró el canvas del juego');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const confirmBtn = page.getByTestId('desktop-confirm-placement-btn');

  await page.keyboard.press('KeyB');
  await confirmBtn.waitFor({ timeout: 5_000 });
  await page.mouse.click(cx, cy, { button: 'right' });
  await confirmBtn.waitFor({ state: 'hidden', timeout: 5_000 });
  await page.keyboard.press('KeyB');
  await confirmBtn.waitFor({ timeout: 5_000 });
  await page.keyboard.press('Escape');
  await confirmBtn.waitFor({ state: 'hidden', timeout: 5_000 });
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, 300);
  await page.mouse.click(cx + 200, cy + 120);
  log('cimiento cancelado con clic derecho y con Escape, rueda y clic de ataque');

  step = 'modo muralla';
  await chooseBuild('wall-mode-btn');
  await page.getByTestId('wall-panel').waitFor({ timeout: 5_000 });
  await page.mouse.click(cx + 160, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    await page.mouse.move(cx + Math.cos(a) * 160, cy + Math.sin(a) * 120, { steps: 3 });
  }
  await page.mouse.up();
  await page.waitForTimeout(600);
  const drawnSegments = Number((await page.getByTestId('wall-segments').innerText()).split('/')[0]);
  if (!(drawnSegments > 0)) throw new Error(`se esperaban tramos dibujados y hay ${drawnSegments}`);
  await page.getByTestId('wall-cancel-btn').click();
  await page.getByTestId('wall-panel').waitFor({ state: 'hidden', timeout: 5_000 });
  log(`muralla: puerta colocada, ${drawnSegments} tramos dibujados y cancelada`);

  step = 'mapa completo';
  await page.getByTestId('open-map-btn').click();
  const mapBox = await page.getByTestId('full-map-canvas').boundingBox();
  if (!mapBox) throw new Error('el mapa completo no se abrió');
  await page.mouse.move(mapBox.x + mapBox.width / 2, mapBox.y + mapBox.height / 3);
  await page.mouse.down();
  await page.getByText('Suelta para volver a tu héroe').waitFor({ timeout: 5_000 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await page.getByTestId('full-map').waitFor({ state: 'hidden', timeout: 5_000 });
  log('mapa completo: abierto, punto mirado y cerrado con Escape');

  step = 'pausa';
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-modal').waitFor({ timeout: 5_000 });
  await page.getByTestId('pause-resume-btn').click();
  await page.getByTestId('pause-modal').waitFor({ state: 'hidden', timeout: 5_000 });
  log('pausa y reanudar');

  step = 'vista cercana';
  await page.getByTestId('view-btn').click();
  await page.getByTestId('crosshair').waitFor({ timeout: 5_000 });
  await page.keyboard.press('KeyB');
  await page.getByTestId('crosshair').waitFor({ state: 'hidden', timeout: 5_000 });
  await page.keyboard.press('KeyB');
  await page.getByTestId('crosshair').waitFor({ timeout: 5_000 });
  await page.keyboard.press('KeyY');
  await page.getByTestId('crosshair').waitFor({ state: 'hidden', timeout: 5_000 });
  log('vista cercana: botón, cambio solo al construir y vuelta con Y');

  step = 'ventana de misiones';
  await page.keyboard.press('KeyO');
  await page.getByTestId('missions-modal').waitFor({ timeout: 5_000 });
  await page.keyboard.press('Escape');
  await page.getByTestId('missions-modal').waitFor({ state: 'hidden', timeout: 5_000 });
  log('misiones: abiertas con O y cerradas con Escape');

  step = 'batalla bloqueada por la misión del día';
  await page.keyboard.press('KeyN');
  await page.getByText(/Primero cumple la misión de hoy/).first().waitFor({ timeout: 5_000 });
  await page.locator('[data-testid="mission-of-day"][data-completed="false"]').waitFor({ timeout: 5_000 });
  if (await page.getByTestId('battle-confirm-btn').isEnabled()) throw new Error('se puede empezar la batalla sin la misión');
  await page.keyboard.press('KeyN');
  await page.keyboard.press('Escape');
  await page.getByTestId('battle-modal').waitFor({ state: 'hidden', timeout: 5_000 });
  await page.getByTestId('day-label').getByText(/Día 1/).waitFor({ timeout: 5_000 });
  log('la batalla no empieza sin cumplir la misión');

  step = 'repetir el día';
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-repeat-day-btn').click();
  await page.getByTestId('pause-confirm-yes').click();
  await page.getByTestId('pause-modal').waitFor({ state: 'hidden', timeout: 5_000 });
  await page.waitForTimeout(600);
  const repeatedGold = await goldValue(page);
  if (repeatedGold !== startGold) {
    throw new Error(`al repetir el día se esperaban ${startGold} de oro y hay ${repeatedGold}`);
  }
  log(`día repetido: el oro gastado en la granja volvió (${repeatedGold})`);

  // Llegar al campamento y vencerlo tarda demasiado para esta prueba: se marca la misión en la partida guardada.
  step = 'continuar con la misión cumplida';
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-return-title-btn').click();
  await page.getByText(/Continuar · Día 1/).first().waitFor({ timeout: 15_000 });
  await page.evaluate(() => {
    const run = JSON.parse(localStorage.getItem('goh_active_run_v1') ?? '{}');
    run.completedMissionIds = ['m_outer_camp'];
    run.dawn.completedMissionIds = ['m_outer_camp'];
    localStorage.setItem('goh_active_run_v1', JSON.stringify(run));
  });
  await page.getByText(/Continuar · Día 1/).first().click();
  await page.locator('[data-testid="mission-of-day"][data-completed="true"]').waitFor({ timeout: 30_000 });
  log('partida continuada con la misión de hoy cumplida');

  step = 'empezar la batalla';
  await page.getByTestId('start-night-btn').click();
  await page.getByTestId('battle-confirm-btn').click();
  await page.getByTestId('day-label').getByText(/Batalla 1/).waitFor({ timeout: 15_000 });
  await page.keyboard.press('KeyR');
  await page.keyboard.down('KeyJ');
  await page.waitForTimeout(8000);
  await page.keyboard.up('KeyJ');
  log('batalla 1 en curso, habilidad del comandante y héroe atacando');

  step = 'volver al título';
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-return-title-btn').click();
  await page.getByText(/Continuar|Jugar — Isla Esmeralda/).first().waitFor({ timeout: 15_000 });
  log('regreso al título');

  step = 'no pisar la partida guardada';
  await page.getByText('Nueva Partida').first().click();
  await page.getByTestId('replace-run-modal').waitFor({ timeout: 5_000 });
  await page.keyboard.press('Escape');
  await page.getByTestId('replace-run-modal').waitFor({ state: 'hidden', timeout: 5_000 });

  step = 'descargar y cargar la partida';
  await page.getByTestId('open-saves-btn').click();
  const downloading = page.waitForEvent('download', { timeout: 10_000 });
  await page.getByTestId('slot-export-1').click();
  const file = await (await downloading).path();
  await page.getByTestId('slot-import-2').click();
  await page.getByTestId('save-file-input').setInputFiles(file);
  await page.locator('[data-testid="save-slot-2"][data-empty="false"]').waitFor({ timeout: 5_000 });
  await page.getByTestId('slot-delete-2').click();
  await page.getByTestId('slot-confirm-yes').click();
  await page.locator('[data-testid="save-slot-2"][data-empty="true"]').waitFor({ timeout: 5_000 });
  await page.keyboard.press('Escape');
  await page.getByTestId('saves-modal').waitFor({ state: 'hidden', timeout: 5_000 });
  log('partida descargada, cargada en el espacio 2 y borrada de ahí');

  // Se salió en plena batalla: al continuar debe retomarse el inicio del día 1 con el oro de ese momento.
  step = 'continuar partida guardada';
  await page.getByText(/Continuar · Día 1/).first().click();
  await page.getByTestId('start-night-btn').waitFor({ timeout: 30_000 });
  const resumedGold = await goldValue(page);
  if (resumedGold !== startGold) {
    throw new Error(`se esperaba retomar con ${startGold} de oro (inicio del día) y hay ${resumedGold}`);
  }
  log(`partida continuada en el inicio del día 1 con ${resumedGold} de oro`);
}

async function main(): Promise<void> {
  const server = await preview({ preview: { port: PORT, strictPort: true, open: false } });
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    // SMOKE_GPU=1 usa la tarjeta gráfica: mismos pasos, varias veces más rápido.
    args: process.env.SMOKE_GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });

  let failed = false;
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.on('pageerror', (err) => errors.push(`[${step}] ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[${step}] consola: ${msg.text()}`);
    });

    console.log('Prueba de humo');
    await run(page);
  } catch (err) {
    failed = true;
    console.error(`\nFalló en el paso "${step}": ${(err as Error).message}`);
  } finally {
    await browser.close();
    await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
  }

  if (errors.length > 0) {
    failed = true;
    console.error('\nErrores del juego:');
    for (const e of errors) console.error(`  ${e}`);
  }

  if (failed) process.exit(1);
  console.log('\nPrueba de humo OK');
}

main();
