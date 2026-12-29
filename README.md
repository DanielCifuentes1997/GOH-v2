# GOH — Guardians of the Hold

[Español](#espanol) | [English](#english)

---

<a id="espanol"></a>

## Español

### Acerca del proyecto y motivación

Soy **Daniel Esteban Cifuentes Blandón**, desarrollador de software y próximo ingeniero de sistemas. Me interesa aprender y comprender cómo funciona la inteligencia artificial y de qué manera se integran hoy las herramientas actuales en flujos reales de ingeniería.

**GOH (Guardians of the Hold)** nació con ese propósito: construir de forma práctica entornos y objetos 3D interactivos directamente en la web. En lugar de quedarme en una prueba aislada, llevé el ejercicio hasta un videojuego funcional y completo, con lógica desacoplada, pruebas unitarias, audio procedural y soporte instalable para escritorio y dispositivos móviles.

---

### De qué trata el juego

**GOH — Guardians of the Hold** es un juego 3D de acción, exploración, construcción libre de fortaleza y defensa nocturna por oleadas, construido para ejecutarse directamente en el navegador.

La partida gira alrededor de un ciclo de **Día y Noche**:

- **Durante el día (exploración, economía y construcción):** Controlas directamente al héroe en una isla 3D dividida por anillos de peligro crecientes. Puedes explorar bosques, mesetas montañosas, pantanos con emboscadas, cavernas subterráneas e islas remotas accesibles en barco; abrir cofres custodiados por guardianes; colocar cimientos libremente alrededor del castillo para levantar torres defensivas, murallas, granjas, cuarteles y armerías; y reclutar un ejército combinado.
- **Durante la noche (defensa táctica y jefes):** Oleadas de facciones enemigas con distintos roles (vanguardia con escudo, hostigadores a distancia, asedio y soporte) avanzan hacia tu fortaleza. Combates junto a tus tropas impartiendo órdenes tácticas en tiempo real (*Seguir*, *Cargar*, *Mantener posición* y *Retirada*) hasta enfrentar a los jefes de campaña.
- **Progresión y rejugabilidad:** Incluye 3 biomas jugables, modo infinito, 5 comandantes con habilidad activa propia, 3 armas desbloqueables con ataques especiales (Espada, Arco y Báculo), reliquias, mejoras permanentes con coronas, clima dinámico y eventos tácticos al amanecer.

---

### Tecnologías y herramientas utilizadas

| Área | Herramienta / Tecnología | Uso en el proyecto |
| --- | --- | --- |
| Lenguaje | TypeScript | Tipado estático en toda la lógica del motor, reglas e interfaz |
| Interfaz de usuario | React 19 | HUD, menús, paneles tácticos, pantallas modales y controles táctiles |
| Motor 3D | Three.js | Renderizado WebGL, iluminación, cámara orbital y modelos low-poly procedurales |
| Estilos | Tailwind CSS v4 | Diseño responsivo para pantallas de escritorio y teléfonos en horizontal/vertical |
| Empaquetador | Vite 8 | Servidor de desarrollo rápido y compilación optimizada para producción |
| Soporte PWA | vite-plugin-pwa (Workbox) | Manifiesto web, caché offline e instalación en pantalla de inicio (Android e iOS) |
| Audio | Web Audio API | Síntesis procedural de música adaptativa (5 estados) y efectos de sonido sin archivos externos |
| Persistencia | localStorage | Guardado local de progreso permanente, configuración y partidas activas |
| Iconografía | Lucide React | Íconos vectoriales de interfaz y controles |
| Pruebas | Node Test Runner + tsx | Pruebas unitarias sobre las reglas puras del juego |

---

### Arquitectura general

El proyecto separa la lógica de juego de la capa de presentación para facilitar su mantenimiento y validación:

- **Motor y simulación (`src/game/`):** Orquesta el bucle principal de Three.js, la generación procedural del mundo, cuevas e islas, la construcción libre, el comportamiento de enemigos y tropas aliadas, el sistema de combate y partículas, el clima 3D y el motor de audio procedural.
- **Reglas puras (`src/game/rules.ts` y `src/game/rules.test.ts`):** Contiene validaciones de terreno, colocación de cimientos, escalado de oleadas, economía, zonas de peligro, cálculo de modificadores y sanitización de guardado. Está desacoplado del DOM y de WebGL para ejecutarse con pruebas unitarias rápidas.
- **Interfaz y controles (`src/components/` y `src/App.tsx`):** Capa en React que consume instantáneas del estado del motor para renderizar el HUD, minimapa, modales y controles multitáctiles sin acoplar el renderizado 3D al ciclo de render de React.
- **Configuración PWA (`vite.config.ts`, `public/`):** Gestiona los íconos de aplicación, el registro del Service Worker y el funcionamiento offline.

---

### Controles

#### Escritorio (PC)

- **Esquema moderno (predeterminado):**
  - Movimiento: `W`, `A`, `S`, `D`
  - Atacar: clic izquierdo o barra espaciadora
  - Habilidad especial del arma: clic derecho o `Q`
  - Habilidad de comandante: `F`
  - Dash: `Shift`
  - Interactuar / abrir cofres / entrar a cuevas: `R`
  - Modo cimiento: `C`
  - Órdenes de ejército: `E` (Seguir), `X` (Cargar), `H` (Mantener), `J` (Retirada)
  - Rotar cámara: arrastrar con clic derecho; zoom con la rueda del ratón
  - Pausa: `Esc`
- **Esquema clásico:** Disponible desde el menú de Pausa (movimiento con teclas de flecha).

#### Dispositivos móviles (Android / iPhone)

- **Joystick virtual izquierdo:** Movimiento continuo del héroe.
- **Arco de combate derecho:** Botón de ataque continuo (mantener presionado) y disparo multitáctil simultáneo para **Esp**, **Cmd** y **Dash** sin soltar el joystick.
- **Cámara táctil:** Arrastrar sobre el mapa para girar la cámara, también mientras se camina. Dos vistas fijas: de arriba y cercana.
- **Instalación como app (PWA):** Compatible con instalación en pantalla de inicio y uso offline.

---

### Requisitos previos

- **Node.js** versión 20 o superior
- **npm** (incluido con Node.js)
- Navegador moderno con soporte para WebGL2

---

### Descarga y ejecución local

1. Abre una terminal en la carpeta del proyecto.

2. Instala las dependencias:

```bash
npm install
```

3. Inicia el servidor de desarrollo (puerto `3100`):

```bash
npm run dev
```

Abre `http://localhost:3100` en tu navegador.

---

### Scripts disponibles

```bash
# Servidor de desarrollo
npm run dev

# Compilación de producción (carpeta dist/)
npm run build

# Vista previa de la compilación de producción
npm run preview

# Verificación de tipos con TypeScript
npm run lint

# Pruebas unitarias de reglas del juego
npm test

# Verificación completa: tipos + pruebas + compilación
npm run check

# Prueba de humo: compila, abre el juego en Edge sin ventana y juega un recorrido corto
npm run smoke
```

---

### Autor

**Daniel Esteban Cifuentes Blandón**
Desarrollador de software y próximo ingeniero de sistemas.
GitHub: [https://github.com/DanielCifuentes1997](https://github.com/DanielCifuentes1997)

### Derechos

© 2026 Daniel Esteban Cifuentes Blandón. Todos los derechos reservados.

---

<a id="english"></a>

## English

### About the Project and Motivation

I am **Daniel Esteban Cifuentes Blandón**, a software developer and soon-to-be systems engineer with a strong interest in learning and understanding how artificial intelligence works in practice.

**GOH (Guardians of the Hold)** was created as a hands-on project to build interactive 3D experiences directly on the web. Rather than stopping at a small prototype, I carried the project through to a complete playable game with decoupled game rules, unit tests, procedural audio, and installable PWA support for desktop and mobile devices.

---

### What the Game Is About

**GOH — Guardians of the Hold** is a browser-based 3D action, exploration, freeform base-building, and night-wave defense game.

Gameplay revolves around a **Day and Night** cycle:

- **Day phase (exploration, economy, and construction):** Directly control the hero across a 3D island organized into escalating danger rings. Explore forests, mountain plateaus, ambush swamps, enterable caves, and remote islands reached by boat; unlock guardian-sealed chests; freely place foundations around your castle to build towers, walls, farms, barracks, and armories; and recruit a combined-arms army.
- **Night phase (tactical defense and bosses):** Waves of distinct enemy factions—featuring shield frontlines, ranged skirmishers, siege units, and support casters—march on your hold. Fight alongside your troops using real-time tactical orders (*Follow*, *Charge*, *Hold Position*, and *Retreat*) and face multi-phase campaign bosses.
- **Progression and replayability:** Features 3 playable biomes, endless mode, 5 commanders with unique active skills, 3 unlockable weapons with special abilities (Sword, Bow, and Staff), relics, permanent crown upgrades, dynamic weather, and tactical dawn events.

---

### Tech Stack and Tools

| Layer | Technology / Tool | Role in the Project |
| --- | --- | --- |
| Language | TypeScript | Static typing across engine systems, game rules, and UI |
| UI Framework | React 19 | HUD, tactical panels, modals, and mobile touch controls |
| 3D Engine | Three.js | WebGL rendering, lighting, orbital camera, and procedural low-poly geometry |
| Styling | Tailwind CSS v4 | Responsive layouts across desktop and mobile portrait/landscape viewports |
| Build Tool | Vite 8 | Fast local dev server and optimized production bundling |
| PWA Support | vite-plugin-pwa (Workbox) | Web app manifest, offline caching, and Home Screen installation (Android & iOS) |
| Audio | Web Audio API | Zero-asset procedural adaptive soundtrack (5 moods) and synthesized SFX |
| Persistence | localStorage | Local storage for permanent progression, preferences, and active run checkpoints |
| Icons | Lucide React | Crisp vector icons across HUD and controls |
| Testing | Node Test Runner + tsx | Unit test suite covering pure game logic and math |

---

### High-Level Architecture

The codebase separates simulation logic from UI rendering to stay maintainable and testable:

- **3D Engine & Simulation (`src/game/`):** Manages the Three.js render loop, procedural world generation (main island, caves, and remote islands), freeform building placement, enemy and allied army AI, combat and pooled particle effects, dynamic 3D weather, and procedural audio synthesis.
- **Pure Game Rules (`src/game/rules.ts` & `src/game/rules.test.ts`):** Houses terrain math, foundation placement validation, wave scaling, economy formulas, danger-ring logic, modifier stacking, and save sanitization—completely decoupled from DOM and WebGL for fast unit testing.
- **UI & Input Layer (`src/components/` & `src/App.tsx`):** React components consuming lightweight engine snapshots to render the HUD, tactical minimap, modals, and multi-touch controls without coupling the 3D loop to React re-renders.
- **PWA Configuration (`vite.config.ts`, `public/`):** Handles app icons, Service Worker registration, foreground update checks, and offline playability.

---

### Controls

#### Desktop (PC)

- **Modern profile (default):**
  - Move: `W`, `A`, `S`, `D`
  - Attack: Left click or `Space`
  - Weapon special skill: Right click or `Q`
  - Commander skill: `F`
  - Dash: `Shift`
  - Interact / open chests / enter caves: `R`
  - Foundation placement mode: `C`
  - Army orders: `E` (Follow), `X` (Charge), `H` (Hold), `J` (Retreat)
  - Camera: Right-click drag to orbit, mouse wheel to zoom
  - Pause: `Esc`
- **Classic profile:** Switchable from the Pause menu (arrow keys for movement).

#### Mobile (Android / iPhone)

- **Left virtual joystick:** Continuous hero movement.
- **Right combat arc:** Hold-to-attack button plus simultaneous multi-touch triggers for **Esp**, **Cmd**, and **Dash** without releasing the joystick.
- **Touch camera:** Drag on the map to orbit and pinch with two fingers to zoom.
- **Installable PWA:** Supports Add to Home Screen installation and offline caching.

---

### Prerequisites

- **Node.js** 20 or higher
- **npm** (bundled with Node.js)
- A modern browser with WebGL2 support

---

### Getting Started

1. Open a terminal in the project folder.

2. Install dependencies:

```bash
npm install
```

3. Start the local development server (port `3100`):

```bash
npm run dev
```

Open `http://localhost:3100` in your browser.

---

### Available Scripts

```bash
# Start development server
npm run dev

# Build for production (outputs to dist/)
npm run build

# Preview production build locally
npm run preview

# Run TypeScript type check
npm run lint

# Run unit tests for pure game rules
npm test

# Full check: types + tests + production build
npm run check

# Smoke test: builds, opens the game in headless Edge and plays a short run
npm run smoke
```

---

### Author

**Daniel Esteban Cifuentes Blandón**
Software developer and upcoming systems engineer.
GitHub: [https://github.com/DanielCifuentes1997](https://github.com/DanielCifuentes1997)

### Rights

© 2026 Daniel Esteban Cifuentes Blandón. All rights reserved.
