# Guía de Desarrollo: Arquitectura y Pipeline (Bun + React + Phaser 4)

Referencia práctica para mantener, extender y probar **PrettyDecision** con **Bun** nativo, **TypeScript 7**, **React 19** y **Phaser 4**.

## 1. Estructura de Carpetas

```text
PrettyDecision/
├── shared/          # Tipos de red, catálogo Adiviná quién, saneamiento y máquina de estados pura
├── server/          # Servidor Bun.serve(), router HTTP/seguridad, despachador WS y guardia Radmin
├── scripts/         # Empaquetado (Bun.build) y watcher de desarrollo
├── client/          # Frontend React 19 + Phaser 4 empaquetado desde index.html
│   ├── assets/      # Sprites WebP, favicon SVG, fuentes WOFF2 y sonidos MP3 copiados al build
│   └── src/
│       ├── art/     # Texturas procedurales y apariencia del mate y vapor
│       ├── audio/   # Web Audio: sonidos grabados, síntesis y música opcional
│       ├── components/ # HUD, helpers de vista, decisiones de turno, Adiviná quién y diálogos
│       ├── net/     # Cliente WebSocket nativo con reconexión
│       ├── scenes/  # BootScene, TableScene, GuessWhoBoard, guessWhoLayout y rigs/
│       └── styles/  # CSS full-viewport 100dvw x 100dvh sin scroll
├── tests/           # Pruebas bun:test de lógica, cliente WS, apariencia, audio y servidor
└── docs/            # Specs ligeras y guías de color, diseño y desarrollo
```

## 2. Reglas Clave de Implementación

- **100% Bun nativo**: no usa Vite, `ws`, `tsx` ni Vitest. `Bun.build` compila `client/index.html` (TSX/React + CSS + Phaser) hacia `dist/client`, y `Bun.serve()` sirve estáticos y WebSocket en el mismo puerto.
- **Seguridad en `Bun.serve()`**: `server/httpRouter.ts` centraliza todos los archivos estáticos pasando por `fetch(req, server)` (sin `routes` estáticas que salten el chequeo de IP), aplica compresión `gzip` con caché controlada e `idleTimeout: 120` s en `Bun.serve()`, verificando `server.requestIP(req)` dentro de `26.0.0.0/8` o loopback local, y validando `Origin` antes de `server.upgrade(req)`.
- **Despacho WebSocket y reconexión**: `server/wsMessageRouter.ts` desacopla cada mensaje autenticado en un mapa de handlers tipado, y `server/gameServer.ts` usa `reconnectPlayer` cuando un asiento activo vuelve con su `sessionToken` para conservar bebidas y paletas.
- **Puente limpio React ↔ Phaser**: React posee los formularios, barra HUD y ciclo de vida del `GameClient`; Phaser se monta una sola vez en su contenedor (`game.destroy(true)` al desmontar para soportar `StrictMode`) y `TableScene` coordina subsistemas enfocados (`LampBellRig`, `RadioRig`, `AcRig`, `DrinkRigController`, `ArmPaddleRig`, `GestureChoreographer`, `PaperRig`, `CatPlushieManager` y `GuessWhoBoard`). `AcRig` usa `acLayout.ts` (`tests/acLayout.test.ts`) para las hitboxes del control ampliado, los colores del LCD y las partículas de brisa, coordinado con `acRemoteHolder` en `shared/gameMachine.ts`.
- **Adiviná quién opcional y renderizado en `GuessWhoBoard`**: el Anfitrión elige en el paso `Inicio` del `LobbyDialog` si empieza con `guess_who` o directo en `writing_note`. `GameServer` conserva un personaje secreto por asiento y `guess_who:private_state` solo envía el propio al cliente correspondiente. `GuessWhoBoard` usa `Mesh2D` con `flipV = true` en WebGL (y `Image` en Canvas) para mantener las tarjetas orientadas al derecho y proyecta las dos bandejas desde `guessWhoLayout.ts`. Las tarjetas se generan en canvas `192x258` (proporción `256:344`) con banda de nombre independiente (`210x110`, filtro lineal) proyectada mediante `GUESS_WHO_NAME_BAND_UV`. `GuessWhoControls` gestiona hitboxes de descarte/inspección con resaltado dorado pulsante, flujo progresivo de turno (**Hacer una pregunta** / **Ya sé quién es**), respuestas **Sí** / **No**, **Terminar turno** y **Ya sé quién es** tras recibir respuesta en el descarte, **Nueva partida** y **Jugar a las notas** al ganar, y acercamiento ampliado.
- **Borrador local, sobre y nota compartida**: al comenzar `writing_note`, el cliente autor muestra `NoteDialog` en etapa `envelope` (sobre cerrado centrado) sobre `noteFlow.ts` (`envelope` → `opening` → `sheet` → `sending`); `paper:writing` permanece en `idle` hasta abrir el sobre y la mesa oculta duplicados mediante `TableScene.setNoteOverlayOpen`. Si vuelve a la mesa (`Esc`, clic afuera o **Volver a la mesa**), `openedNoteTurns` recuerda la ronda abierta para reabrir directo en la hoja y `PaperRig` deja el sobre clickeable en el lado del autor mientras `noteCompose === 'idle'`. Para quien observa enfrente, `PaperRig` (`paper_compose_top`), `getTableNoteInkLayout` y `TableScene` rotan 180° la hoja pautada, los trazos y la birome alrededor del cuerpo del papel para respetar la perspectiva real de escritura desde el primer renglón hacia abajo. El borrador vive en React hasta pulsar **"Enviar nota"** (`Enter` envía, `Shift+Enter` salta de renglón). `turn:pass` transmite `noteText`; el servidor lo sanea y lo difunde en `paper.questionText` con `paper.answerReady = false`. En `passed_answering`, el receptor abre el sobre hacia la hoja limpia y recién al volver a la mesa emite `paper:ready_to_answer`, habilitando las paletas en `getSeatPaddleVisibility` y `selectPaddle` para responder con `turn:paddle`; esa transición guarda la respuesta, revela la nota y cierra la ronda. El sobre cerrado no implica confidencialidad del contenido enviado.
- **Arte y claves de texturas**: `BootScene.preload()` carga los WebP de `client/assets/` (híbrido `lossless` en sprites 16-bit y `q92`/`q94` en fondo, retratos y radio); `client/src/art/pixelSprites.ts` registra las texturas procedurales restantes (paletas, papel, halos y chorros). Para reemplazar un asset, conservá su clave, lienzo, anclaje e interacción y revisá sus consumidores. `prop_yerba.webp` es el recorte transparente de Primicia, compartido por el selector y ambos lados de la mesa.
- **Pulgar arriba**: `thumbs_up` viaja como gesto validado por el servidor. `ArmPaddleRig` y `GestureChoreographer` animan el brazo derecho con `arm_male_thumbsup` o `arm_female_plain_thumbsup` desde la pose neutral sin desplazarlo hacia el centro. Al terminar el gesto se recuperan ambas posturas y las paletas, incluso si otro gesto lo interrumpe.
- **Apariencia de bebidas**: `client/src/art/drinkAppearance.ts` selecciona la textura del mate, calcula las poses del vapor y define tanto la mini-carta de bebidas (`prop_drink_card_mate` / `prop_drink_card_coffee` en `DRINK_MENU_CARD_POSE`) como la coreografía y tiempos del intercambio (`DRINK_SWITCH_ANIMATION` y `getDrinkSwitchTiming`) sin depender de Phaser, compartidos con `DrinkRigController` y `RetroAudio.playDrinkSwitch`. `prop_mate_damp` mantiene la yerba húmeda cuando `mateStage === 'ready'` y el agua llega a cero; `prop_mate_1` queda reservado a la yerba seca. El vapor usa las tres imágenes existentes con una textura curva, expansión y desvanecimiento continuo; su visibilidad sigue el estado autoritativo y se oculta durante el retiro/llegada del intercambio. `tests/drinkAppearance.test.ts` cubre el ciclo completo, la continuidad del vapor, la mini-carta y los tiempos del intercambio.
- **Audio del gatito y timers SFX**: `RetroAudio` precarga dos MP3 y controla un único grupo de fuentes activo para miau/ronroneo de ambos peluches, cancelando además los temporizadores `setTimeout` pendientes de SFX al silenciar (`toggleSfx`) o destruir (`dispose`). Descarta repeticiones mientras suena, eventos recibidos en suspensión y reproducciones diferidas tras una carga. Ver [fuentes y mezcla](audio-credits.md).
- **Emisoras de radio y filtro de parlante**: `client/src/audio/radioStations.ts` define las 12 emisoras chill con subgéneros y frases A/B de 6 a 8 compases, mientras `client/src/audio/radioSynth.ts` sintetiza cada arreglo a través de `createSpeakerCabinetBus` (`highpass 340 Hz`, `bandpass 920 Hz` y `lowpass 1240–1360 Hz`). `RetroAudio` solo coordina el transporte, la estática analógica y el corte automático de la música principal.
- **Reglas de mantenimiento**: [AGENTS.md](../../AGENTS.md) exige SOLID, Clean Code y TDD para cambios de lógica. El README, las specs y las guías afectadas se actualizan junto con el comportamiento, incluidas las mecánicas; los cambios de arte o documentación se verifican directamente.

## 3. Flujo de Trabajo y Comandos

- **Comando unificado (`bun run dev`)**: `scripts/dev.ts` compila el cliente minificado con `sourcemap: 'linked'` ante cambios y levanta `bun --watch server/index.ts`, enlazando automáticamente a la IP `26.x.x.x` de Radmin VPN si está conectada (más `127.0.0.1` y `?seat=guest` opcional local).
- **Verificación obligatoria tras cambios**:
  1. `bun test` — verifica transiciones de turno, cliente WS, helpers HUD, geometría de bandejas, detección/rechazo de IPs Radmin, flujo WebSocket real con `Bun.serve()` y audio.
  2. `bun run build` — valida `tsc --noEmit` y genera `dist/client` sin errores.
