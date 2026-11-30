# PrettyDecision

Juego de mesa social en alta definición retro (`1920x1080`) para dos jugadores de escritorio conectado exclusivamente a través de **Radmin VPN**, pensado para acompañar charlas y preguntas por voz en Discord.

## Qué incluye el proyecto

- **Mesa en primera persona (Phaser 4 Full HD `1920x1080`)**: tus brazos entran desde abajo y los del otro jugador desde arriba en diagonal natural (brazos limpios sin reloj duplicado; si la otra persona cierra la ventana, su asiento queda vacío sin manos ni bebida).
- **Paletas separadas `SÍ` / `NO`**: las tuyas descansan boca arriba y las del oponente boca abajo hasta voltear al responder. En Ronda 1 pregunta quien eligió Masculino y responde primero quien eligió Femenino; luego alternan.
- **Papel secreto boca abajo**: quien responde primero puede pasar la misma pregunta deslizando un papel boca abajo; el receptor puede escribir una nota privada y decidir si mostrarla en la mesa o guardarla en secreto sin que viaje nunca por red.
- **Bebida a elección (`Mate` o `Café`)**:
  - **Mate**: arranca vacío con la bombilla puesta, acompañado de la **yerba** y el **termo**. Sigue el orden real: primero ponés la yerba, después cebás con el termo (chorro de agua caliente y vapor) y tomás con sonido realista de bombilla hasta acabarse el agua.
  - **Café**: taza individual con niveles que se rellena con jarra volcando café visible cuando queda vacía.
- **Props y acciones en español rioplatense**: lámpara con cuerdita animada, timbre de bronce, **13 peluches gatito** distintos (`Tirar gatito`), `Hacer toc-toc`, `Mover dedos`, `Saludar`, `Aplaudir`, `Chocar los 5`, `Mandar corazón` y `No sé` (*paraguita*).
- **HUD en español rioplatense (React 19) y 100% Bun nativo**: servidor HTTP/WS con `Bun.serve()`, `Bun.build` y detección estricta `26.x.x.x`.

## Requisitos

- Windows con **Radmin VPN** activo y ambos jugadores en la misma red virtual (`26.x.x.x`).
- **Bun 1.4+** en el equipo del **Anfitrión**.
- Navegador de escritorio moderno (Chrome, Edge o Firefox) para ambos jugadores.

## Inicio rápido

1. Instalá dependencias en la raíz del proyecto:
   ```bash
   bun install
   ```
2. Iniciá el servidor del anfitrión (compila React + Phaser con `Bun.build` y enlaza estrictamente a Radmin VPN):
   ```bash
   bun run play
   ```
3. En consola vas a ver dos URLs:
   - **Anfitrión**: abrí `http://127.0.0.1:3000` en tu navegador.
   - **Invitado**: compartí `http://<IP-Radmin-Host>:3000` por Discord; no necesita instalar nada.
4. Cada jugador completa el wizard de ingreso sin preselección (`1. Apodo` -> `2. Género` -> `3. Bebida`); si el primero ya entró, el segundo salta el paso de género con el disponible ya asignado y solo elige `Mate` o `Café`.

## Comandos útiles

| Comando | Propósito |
| :--- | :--- |
| `bun run play` | Compila el frontend con `Bun.build` y levanta `Bun.serve()` en modo estricto Radmin VPN (`26.x.x.x`). |
| `bun run dev` | Observa cambios en `client/`, recompila el bundle al instante y corre `bun --watch server/index.ts --dev`. |
| `bun run build` | Verifica tipos (`tsc --noEmit`) y genera `dist/client` mediante `scripts/build.ts`. |
| `bun test` | Ejecuta la suite `bun:test` (máquina de estados, guardia Radmin y WebSocket nativo). |

## Mapa de documentación

- [Spec funcional del juego](docs/specs/game-spec.md): reglas de turno, asiento vacío, tazas, gatitos, paletas y privacidad del papel.
- [Spec de red y Radmin VPN](docs/specs/network-radmin-spec.md): validación estricta `26.0.0.0/8`, asientos y contratos WebSocket.
- [Guía de colores 16-bit](docs/guides/color-guide.md): paleta Nocturno Cálido, rampas por material y reglas de contraste.
- [Guía de diseño y UX](docs/guides/design-guide.md): resolución `1920x1080`, orientación espacial, bebidas, brazos y audio.
- [Guía de desarrollo](docs/guides/development-guide.md): arquitectura Bun + React 19 + Phaser 4, sprites y pruebas.
