# Spec de Red y Radmin VPN

Especificación del transporte local HTTP + WebSocket sobre `Bun.serve()` restringido a Radmin VPN.

## 1. Enlace y Filtro Radmin VPN (`26.0.0.0/8`)

- **Detección de adaptador**: al iniciar (`bun run dev`), el servidor inspecciona `os.networkInterfaces()` buscando una interfaz IPv4 en `26.0.0.0/8` (priorizando adaptadores con nombre que incluya `Radmin`).
- **Inicio dual (Radmin o solo local)**: si detecta una IP `26.x.x.x`, enlaza `<radminIp>:<port>` junto a `127.0.0.1:<port>` compartiendo el mismo estado; si Radmin no está activo, inicia solo en `127.0.0.1:<port>`. Ninguna interfaz LAN/Wi-Fi queda expuesta.
- **Puertos y sockets**:
  - Ambos listeners comparten `fetch` y estado; los clientes externos quedan restringidos a `26.0.0.0/8`.
- **Validación, compresión y timeout en cada petición HTTP y `upgrade` WebSocket**:
  - Todos los estáticos de `dist/client` pasan por `fetch(req, server)` verificando `server.requestIP(req)` en `26.0.0.0/8` o loopback local, y validando `Origin` antes de `server.upgrade(req)`.
  - `Bun.serve()` configura `idleTimeout: 120` segundos (en HTTP y WebSocket con `sendPings: true`), `server/httpRouter.ts` comprime con `gzip` los archivos estáticos de texto/JS/CSS cuando el cliente envía `Accept-Encoding: gzip` junto a `Cache-Control`, y `scripts/build.ts` siempre minifica el bundle (usando `sourcemap: 'linked'` en `dev` para evitar bloques inline pesados).

## 2. Asignación de Asientos, Reconexión y Asiento Vacío

- **Host**: quien conecta desde loopback (`127.0.0.1`/`::1`) o desde la propia `radminIp` del servidor (salvo `?seat=guest` opcional para probar dos asientos locales).
- **Guest**: cualquier cliente proveniente de otra IP `26.x.x.x` distinta a la del Host.
- **Reconexión con `sessionToken`**: si un jugador ya conectado vuelve a enviar `hello` con el `sessionToken` vigente de su asiento, se reemplaza su socket preservando el progreso en curso (bebida, mate, paleta y composición) y reenviando `guess_who:private_state` si corresponde.
- **Liberación inmediata**: al cerrarse el WebSocket activo de un jugador (`close`), el servidor limpia su apodo, género, paletas, rotación de token de sesión y posesión del control de aire si la tenía (`vacateSeat`, reiniciando el aire si quedan ambos asientos vacíos), y difunde `state` con el asiento vacío.

## 3. Contrato de Mensajes WebSocket (JSON)

### Cliente -> Servidor (`ClientMessage`)

| Tipo | Campos | Regla |
| :--- | :--- | :--- |
| `hello` | `nickname`, `armStyle`, `drinkStyle?`, `gameMode?`, `sessionToken?` | Sanea apodo (`2..16`), valida género libre (`GENDER_TAKEN`), bebida (`mate` o `coffee`), modo inicial del Host (`'guess_who' \| 'notes'`) y confirma asiento. |
| `turn:paddle` | `choice: 'yes' \| 'no'` | Solo `paper.holderSeat` en `passed_answering` con `paper.answerReady === true`; guarda la respuesta, revela la nota y cierra la ronda. |
| `turn:pass` | `noteText: string` | Solo `starterSeat` en `writing_note`; exige texto no vacío, saneado a 160 caracteres, y lo guarda en `paper.questionText` del estado compartido. |
| `turn:next_round` | — | En `round_complete` (cualquiera) o en `writing_note` (solo `starterSeat` para saltear sin escribir); limpia el papel, las paletas y el estado de escritura, suma 1 a `round` y alterna `starterSeat`. |
| `guess_who:ask` | `trait: GuessWhoTrait` | Solo `activeSeat` en `guess_who`; exige un rasgo válido no preguntado antes por ese jugador. Pasa a `guess_who_answer`. |
| `guess_who:answer` | `answer: boolean` | Solo `activeSeat` en `guess_who_answer`; valida contra el personaje secreto propio, agrega al historial público y pasa a `guess_who_discard`. |
| `guess_who:toggle` | `characterId: GuessWhoCharacterId` | Solo `activeSeat` en `guess_who_discard`; baja una tarjeta aún levantada cuyo perfil quede descartado por respuestas confirmadas o adivinanzas fallidas (`RULE_DENIED` si ya está baja o sigue siendo válida). |
| `guess_who:end_discard` | — | Solo `activeSeat` en `guess_who_discard` cuando no quedan tarjetas pendientes marcadas (`RULE_DENIED` si falta bajar alguna); limpia `discardBaseline`, vuelve a `guess_who`, cede el turno y suma 1 a `round` cuando vuelve a `starterSeat`. |
| `guess_who:guess` | `characterId: GuessWhoCharacterId` | Solo `activeSeat` en `guess_who` o `guess_who_discard`; un acierto termina en `guess_who_complete` revelando secretos; un error limpia `discardBaseline`, baja la tarjeta, vuelve a `guess_who`, cede el turno y suma 1 a `round` cuando vuelve a `starterSeat`. |
| `guess_who:continue` | `mode?: 'guess_who' \| 'notes'` | En `guess_who_complete`; reinicia a `round = 1`. Con `mode: 'guess_who'` alterna `starterSeat`, reparte nuevos `guess_who:private_state` y abre otra partida de `guess_who`; con `'notes'` (por defecto) limpia secretos y pasa a `writing_note`. |
| `paper:writing` | `mode: 'idle' \| 'poised' \| 'typing'`, `length?: number` | Solo `starterSeat` en `writing_note`; muestra hoja y birome quieta (`poised`) o trazando (`typing`), acotando `noteDraftLength` a `0..160` (`0` al pasar a `idle`) para renderizar trazos de tinta sin exponer palabras. |
| `paper:ready_to_answer` | — | Solo `paper.holderSeat` en `passed_answering` al volver de leer la hoja abierta; activa `paper.answerReady` para mostrar y habilitar las paletas `SÍ`/`NO`. |
| `table:prop` | `prop: 'lamp' \| 'bell' \| 'remote' \| 'radio_batteries' \| 'radio' \| 'radio_tune' \| 'radio_antenna'` | Cualquier jugador conectado; sincroniza lámpara (cuerdita), timbre, interruptor vintage de luz de techo (`remote`), inserción de pilas (`radio_batteries`), encendido/apagado de radio (`radio`, exige pilas), cambio de estación (`radio_tune`, exige radio encendida) y movimiento aleatorio no repetido de la antena (`radio_antenna`, 6 poses). |
| `radio:volume` | `delta: 1 \| -1` | Cualquier jugador conectado; ajusta `radioVolume` en pasos de `5%` acotados entre `0` y `100` (`RADIO_VOLUME_LIMIT` en tope/piso) y difunde `fx` `radio_volume`. |
| `ac:grab` | — | Toma posesión exclusiva del control de aire (`acRemoteHolder === null`, si ya está tomado responde `AC_REMOTE_BUSY`). |
| `ac:release` | — | Devuelve el control de aire a la mesa (`acRemoteHolder === seat`). |
| `ac:power` | — | Solo `acRemoteHolder`: alterna `acOn` y difunde `fx` `ac_power`. |
| `ac:temp` | `delta: 1 \| -1` | Solo `acRemoteHolder` con `acOn === true` (`AC_POWER_OFF` si está apagado); ajusta `acTemp` entre `16` y `30` (`AC_TEMP_LIMIT` fuera de rango) y difunde `fx` `ac_temp`. |
| `ac:mode` | — | Solo `acRemoteHolder` con `acOn === true` (`AC_POWER_OFF` si está apagado); alterna `acMode` entre `'cool'` y `'heat'` y difunde `fx` `ac_mode`. |
| `mug:sip` | — | Para jugadores con `coffee`: baja un nivel (`3..0`) o inicia recarga con jarra si estaba vacía. |
| `yerba:pour` | — | Para jugadores con `mate`: agrega yerba cuando `mateStage === 'empty'`. |
| `termo:cebar` | — | Para jugadores con `mate`: exige yerba puesta (no vacía ni lavada) y ceba agua caliente hasta llenar (`0..3`). |
| `mate:sip` | — | Toma agua (`3..0`) marcando `washed` tras 2 cebadas; un clic en estado `washed` vacía el mate (`mate_empty`). |
| `drink:switch` | — | Alterna la bebida del asiento entre `mate` y `coffee`, detiene recargas/cebadas activas, reinicia contadores de bebida y difunde `fx` `drink_switch`. |
| `table:gesture` | `gesture: 'tap_wood' \| 'wiggle_fingers' \| 'wave' \| 'clap' \| 'high_five' \| 'heart' \| 'shrug' \| 'thumbs_up'` | Cualquier jugador conectado; difunde gesto en mesa. Si dos `high_five` coinciden en `<=2.6s`, difunde `high_five_hit`. |
| `table:throw_cat` | — | Sortea un peluche distinto (`0..12`), actualiza `cats[receptor]` sin quitar el del otro lado y difunde lanzamiento. |
| `table:pet_cat` | `targetSeat?` | Si hay peluche en `targetSeat`, sincroniza `fx` `pet_cat` sobre ese lado (compresión y ronroneo). |

### Servidor -> Cliente (`ServerMessage`)

| Tipo | Campos | Propósito |
| :--- | :--- | :--- |
| `lobby_info` | `suggestedSeat`, `radminIp`, `serverNow?`, `state` | Indica rol detectado (`null` si la mesa ya está completa), género ocupado, reloj de referencia e IP Radmin al abrir el socket. |
| `welcome` | `seat`, `sessionToken`, `radminIp`, `serverNow?`, `state` | Entrega identidad del cliente, reloj del servidor y snapshot completo. |
| `state` | `serverNow?`, `state: TableState` | Snapshot autoritativo tras cualquier transición o vaciado de asiento (incluye `radioAnchorAt` y `radioTuningMs` para sincronizar el compás de la radio). |
| `guess_who:private_state` | `secretCharacterId` | Personaje secreto enviado solo al asiento que lo posee, incluso al reconectar. |
| `fx` | `actorSeat`, `kind`, `key`, `variant?`, `targetSeat?` | Dispara animaciones efímeras (lámpara, sorbo/recarga, timbre, gestos o gatito `0..12` en `targetSeat`). |
| `error` | `code`, `message` | Rechazo limpio (`RULE_DENIED`, `GENDER_TAKEN`, `INVALID_NICKNAME`, `SEAT_TAKEN`, etc.). |
