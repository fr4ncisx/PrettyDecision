# Guía de Desarrollo: Arquitectura y Pipeline (Bun + React + Phaser 4)

Referencia práctica para mantener, extender y probar **PrettyDecision** con **Bun** nativo, **TypeScript 7**, **React 19** y **Phaser 4**.

## 1. Estructura de Carpetas

```text
PrettyDecision/
├── shared/          # Tipos de red, saneamiento y máquina de estados pura
├── server/          # Servidor Bun.serve() HTTP + WebSocket nativo y guardia Radmin
├── scripts/         # Empaquetado (Bun.build) y watcher de desarrollo
├── client/          # Frontend React 19 + Phaser 4 empaquetado desde index.html
│   ├── assets/      # Sprites PNG 32-bit generados e importados por BootScene
│   └── src/
│       ├── art/     # Texturas procedurales de paletas, papel y halo suave
│       ├── audio/   # Sintetizador Web Audio 16-bit (SFX + lo-fi opcional)
│       ├── components/ # HUD React, DesktopGuard, LobbyDialog y NoteDialog
│       ├── net/     # Cliente WebSocket nativo con reconexión
│       ├── scenes/  # BootScene y TableScene (1920x1080)
│       └── styles/  # CSS full-viewport 100dvw x 100dvh sin scroll
├── tests/           # Pruebas bun:test (lógica pura, filtro Radmin, WS Bun.serve)
└── docs/            # Specs ligeras y guías de color, diseño y desarrollo
```

## 2. Reglas Clave de Implementación

- **100% Bun nativo**: no usa Vite, `ws`, `tsx` ni Vitest. `Bun.build` compila `client/index.html` (TSX/React + CSS + Phaser) hacia `dist/client`, y `Bun.serve()` sirve estáticos y WebSocket en el mismo puerto.
- **Seguridad en `Bun.serve()`**: todos los archivos estáticos pasan por `fetch(req, server)` (sin `routes` estáticas que salten el chequeo de IP), verificando `server.requestIP(req)` dentro de `26.0.0.0/8` o loopback local, y validando `Origin` antes de `server.upgrade(req)`.
- **Puente limpio React ↔ Phaser**: React posee los formularios, barra HUD y ciclo de vida del `GameClient`; Phaser se monta una sola vez en su contenedor (`game.destroy(true)` al desmontar para soportar `StrictMode`) y recibe actualizaciones mediante `TableScene.applyState()` y `handleFx()`.
- **Cero secretos en tránsito**: el borrador de la nota privada vive en el estado del modal React de quien escribe hasta pulsar **"Mostrar en mesa"**; **"Guardar en secreto"** limpia el borrador local y envía `action: 'secret'` sin texto.
- **Reemplazo de arte procedural por Aseprite**: `client/src/art/pixelSprites.ts` registra claves estándar en `scene.textures` (`table_bg`, `arm_*`, `paddle_yes`, `paddle_no`, `paper_back`, `paper_front`, `prop_*`). Puedes reemplazarlas en `BootScene.preload()` por PNGs de Aseprite sin tocar `TableScene`.

## 3. Flujo de Trabajo y Comandos

- **Desarrollo local**: `bun run dev` recompila `client/` automáticamente ante cambios con `scripts/dev.ts` y levanta `bun --watch server/index.ts --dev` (habilita `?seat=guest` local).
- **Partida real por Radmin VPN**: `bun run play` ejecuta `scripts/build.ts` (`Bun.build`) y arranca `server/index.ts` enlazado estrictamente a la IP `26.x.x.x` detectada (más `127.0.0.1` para el Host).
- **Verificación obligatoria tras cambios**:
  1. `bun test` — verifica transiciones de turno, privacidad de notas, detección/rechazo de IPs Radmin y flujo WebSocket real con `Bun.serve()`.
  2. `bun run build` — valida `tsc --noEmit` y genera `dist/client` sin errores.
