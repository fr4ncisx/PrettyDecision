<div align="center">

# PrettyDecision

**Mesa interactiva en tiempo real (`1920×1080`) para dos jugadores sobre Radmin VPN.**

![Bun](https://img.shields.io/badge/Bun-1.4%2B-000000?style=flat-square&logo=bun)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?style=flat-square&logo=react&logoColor=black)
![Phaser](https://img.shields.io/badge/Phaser-4.2-8B5CF6?style=flat-square)
![Radmin VPN](https://img.shields.io/badge/Network-Radmin%2026.0.0.0%2F8-F2B04C?style=flat-square)

</div>

---

## Descripción

**PrettyDecision** es una aplicación web de escritorio en tiempo real para dos jugadores conectados exclusivamente por **Radmin VPN** (`26.0.0.0/8`), pensada para acompañar sesiones de conversación por voz. Combina una mesa compartida en primera persona (notas por turnos con paletas `SÍ`/`NO`, minijuego opcional *Adiviná quién*, bebidas interactivas, clima de luz/aire acondicionado, gestos y radio boombox sincronizada).

---

## Arquitectura y Stack

```
shared/   ──► Contratos WebSocket + máquina de estados pura (TableState)
server/   ──► Servidor autoritativo Bun.serve (HTTP + WS + guardia Radmin VPN)
client/   ──► React 19 (HUD, formularios, lifecycle) + Phaser 4 (escena y rigs)
scripts/  ──► Bundling atómico (Bun.build) y live-reload en dev (client/ + shared/)
```

| Capa | Tecnología | Responsabilidad |
| :--- | :--- | :--- |
| **Runtime & Server** | `Bun.serve` (`Bun 1.4+`) | Estado autoritativo, validación de reglas, asientos, timers de bebidas y compresión gzip |
| **Contratos & Lógica** | TypeScript (`shared/`) | Tipos canónicos (`ClientMessage`, `ServerMessage`, `TableState`) y transiciones puras |
| **UI / HUD** | React 19 + CSS arcade | Wizard de ingreso (`localStorage`), diálogos de notas, controles *Adiviná quién* y HUD |
| **Escena & Props** | Phaser 4 (`1920×1080`) | Losa, brazos en perspectiva, bebidas, luces, aire acondicionado, gatos y radio `WTB-732` |
| **Audio** | Web Audio API (`RetroAudio`) | Foley procedural + audio CC0, zumbido AC y radio sincronizada por servidor |

---

## Especificaciones Técnicas

### 1. Máquina de Estados y Sincronización
- **Asientos fijos (`host` / `guest`)**: máximo 2 jugadores conectados con géneros opuestos (`male` / `female`). La desconexión vacía el asiento (`vacateSeat`) y reinicia la ronda/posesión de props.
- **Modos de inicio**: el anfitrión elige **Con Adiviná quién** (`guess_who` → `guess_who_answer` → `guess_who_discard` → `guess_who_complete`) o **Directo a las notas** (`writing_note` → `passed_answering` → `round_complete`).
- **Posesión exclusiva de props**:
  - **Control AC (`acRemoteHolder`)**: `16 °C`–`30 °C`, modos `Frío`/`Calor`, posesión exclusiva hasta devolverlo o abrir nota.
  - **Radio `WTB-732` (`radioHolder` / `radioRequestBy`)**: solo un jugador a la vez en primer plano para operar encendido, dial (`12` estaciones) y volumen (`0%`–`100%` en pasos de `±5%`). Si el otro jugador la solicita, el poseedor recibe un banner en el HUD (`Ceder` / `Seguir usando`); la antena sobre la mesa permanece libre.

### 2. Red y Seguridad (Radmin VPN)
- **Aislamiento de red**: `detectRadminIpv4()` busca interfaces `26.0.0.0/8` (priorizando adaptadores `Radmin`) y bloquea conexiones fuera de Radmin VPN (habilitando `127.0.0.1` y `?seat=guest` en arranque local/dev).
- **Validación HTTP/WebSocket**: verificación estricta de `Origin`, headers de seguridad (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`), prevención de *path traversal*, `idleTimeout >= 120s` y tokens de sesión para reconexión.
- **Privacidad**: en *Adiviná quién* el personaje secreto se envía solo al propietario por mensaje privado; las notas enviadas forman parte del estado compartido.

### 3. Assets, Audio y Versionado
- **Formato de assets**: todos los sprites raster en `client/assets/` (fuera de `raw/`) se mantienen estrictamente en `.webp`, empaquetados hacia `dist/client/assets/`.
- **Audio sincronizado**: reloj alineado con `serverNow` y `radioAnchorAt` para reproducir la misma estación y compás en ambos clientes, con limitador de ganancia segura para auriculares y descarga analógica al encender/apagar.
- **Versionado CalVer**: `package.json` usa `YYYY.M.D` (SemVer válido sin ceros a la izquierda) y la interfaz renderiza `VYYYYMMDD` de forma sutil en la esquina inferior derecha.

---

## Estructura del Repositorio

```text
PrettyDecision/
├── client/
│   ├── assets/          # Sprites .webp, fuentes y audio (.mp3)
│   └── src/
│       ├── art/         # Generadores y layouts visuales
│       ├── audio/       # Motor Web Audio (RetroAudio)
│       ├── components/  # HUD, LobbyDialog, NoteDialog y GuessWhoControls
│       ├── net/         # GameClient WebSocket + reconexión
│       ├── scenes/      # BootScene, TableScene y rigs de props
│       └── styles/      # Hoja de estilos retro arcade
├── server/              # Servidor HTTP/WS, router de mensajes y guardia Radmin
├── shared/              # Protocolo y máquina de estados pura
├── scripts/             # Build atómico (build.ts) y dev server con live-reload (dev.ts)
├── docs/                # Especificaciones funcionales, red y guías técnicas
└── tests/               # Suite bun:test (16 archivos)
```

---

## Requisitos y Ejecución

- **Runtime**: [Bun 1.4+](https://bun.sh/) en el equipo del anfitrión.
- **Red**: Windows con **Radmin VPN** activo (`26.x.x.x`) para partidas remotas; navegador de escritorio moderno para ambos jugadores.

```bash
bun install
bun run dev
```

| Comando | Descripción |
| :--- | :--- |
| `bun run dev` | Compila `dist/client` de forma atómica con sourcemaps, vigila `client/` y `shared/`, enlaza Radmin VPN y recarga navegadores en vivo (`PRETTY_DEV=1`). |
| `bun run build` | Ejecuta `tsc --noEmit` y genera el bundle optimizado en `dist/client`. |
| `bun run start` | Inicia `server/index.ts` en modo estándar sirviendo `dist/client`. |
| `bun test` | Ejecuta la suite completa (`bun:test`: máquina de estados, audio, layouts, WS nativo y seguridad Radmin). |

---

## Documentación Técnica

- [Spec funcional del juego](docs/specs/game-spec.md)
- [Spec de red y Radmin VPN](docs/specs/network-radmin-spec.md)
- [Guía de diseño y UX](docs/guides/design-guide.md)
- [Guía de desarrollo](docs/guides/development-guide.md)
- [Guía de colores 16-bit](docs/guides/color-guide.md)
- [Créditos y mezcla de audio](docs/guides/audio-credits.md)
- [Reglas de ingeniería del repositorio](AGENTS.md)
