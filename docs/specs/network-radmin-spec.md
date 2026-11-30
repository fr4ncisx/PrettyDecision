# Spec de Red y Radmin VPN

Especificación del transporte local HTTP + WebSocket sobre `Bun.serve()` restringido a Radmin VPN.

## 1. Enlace y Filtro Radmin VPN (`26.0.0.0/8`)

- **Detección de adaptador**: al arrancar en modo producción (`bun run play`), el servidor inspecciona `os.networkInterfaces()` buscando una interfaz IPv4 en `26.0.0.0/8` (priorizando adaptadores con nombre que incluya `Radmin`).
- **Fallo seguro**: si no existe IP `26.x.x.x` activa, el proceso aborta con código distinto de cero e instruye conectar Radmin VPN antes de jugar.
- **Puertos y sockets**:
  - Se levanta `Bun.serve()` en `<radminIp>:<port>` y un listener hermano en `127.0.0.1:<port>` compartiendo el mismo estado; ninguna interfaz LAN/Wi-Fi queda expuesta.
- **Validación en cada petición HTTP y `upgrade` WebSocket**:
  - Todos los estáticos de `dist/client` pasan por `fetch(req, server)` verificando `server.requestIP(req)` en `26.0.0.0/8` o loopback local, y validando `Origin` antes de `server.upgrade(req)`.

## 2. Asignación de Asientos y Asiento Vacío

- **Host**: quien conecta desde loopback (`127.0.0.1`/`::1`) o desde la propia `radminIp` del servidor (salvo `?seat=guest` en modo `--dev` / pruebas).
- **Guest**: cualquier cliente proveniente de otra IP `26.x.x.x` distinta a la del Host.
- **Liberación inmediata**: al cerrarse el WebSocket de un jugador (`close`), el servidor limpia su apodo, género, paletas y rotación de token de sesión (`vacateSeat`) y difunde `state` con el asiento vacío.

## 3. Contrato de Mensajes WebSocket (JSON)

### Cliente -> Servidor (`ClientMessage`)

| Tipo | Campos | Regla |
| :--- | :--- | :--- |
| `hello` | `nickname`, `armStyle`, `drinkStyle?`, `sessionToken?` | Sanea apodo (`2..16`), valida género libre, bebida (`mate` o `coffee`) y confirma asiento. |
| `turn:paddle` | `choice: 'yes' \| 'no'` | Solo `activeSeat` en `answering`, `deciding_pass` o `passed_answering`. |
| `turn:pass` | — | Solo `starterSeat` en `deciding_pass`; desliza papel boca abajo al otro jugador. |
| `turn:next_round` | — | En `deciding_pass` (por `starterSeat`) o `round_complete` (cualquier asiento). |
| `paper:writing` | `mode: 'idle' \| 'poised' \| 'typing'` | Solo `starterSeat` en `deciding_pass`; muestra hoja y birome quieta (`poised`) o trazando (`typing`). |
| `paper:close` | `action: 'reveal' \| 'secret'`, `noteText?` | Solo `paper.holderSeat` tras elegir paleta. Si `secret`, descarta `noteText`. |
| `table:prop` | `prop: 'lamp' \| 'bell'` | Cualquier jugador conectado; sincroniza lámpara (con cuerdita) o timbre. |
| `mug:sip` | — | Para jugadores con `coffee`: baja un nivel (`3..0`) o inicia recarga con jarra si estaba vacía. |
| `yerba:pour` | — | Para jugadores con `mate`: agrega yerba cuando `mateStage === 'empty'`. |
| `termo:cebar` | — | Para jugadores con `mate`: exige yerba puesta (no vacía ni lavada) y ceba agua caliente hasta llenar (`0..3`). |
| `mate:sip` | — | Toma agua (`3..0`) marcando `washed` tras 2 cebadas; un clic en estado `washed` vacía el mate (`mate_empty`). |
| `table:gesture` | `gesture: 'tap_wood' \| 'wiggle_fingers' \| 'wave' \| 'clap' \| 'high_five' \| 'heart' \| 'shrug'` | Cualquier jugador conectado; difunde gesto en mesa. Si dos `high_five` coinciden en <=2.6s, difunde `high_five_hit`. |
| `table:throw_cat` | — | Sortea un peluche distinto (`0..12`), actualiza `cats[receptor]` sin quitar el del otro lado y difunde lanzamiento. |
| `table:pet_cat` | `targetSeat?` | Si hay peluche en `targetSeat`, sincroniza `fx` `pet_cat` solo sobre ese lado (compresión y maullido). |

### Servidor -> Cliente (`ServerMessage`)

| Tipo | Campos | Propósito |
| :--- | :--- | :--- |
| `lobby_info` | `suggestedSeat`, `radminIp`, `state` | Indica rol detectado, género ocupado e IP Radmin al abrir el socket. |
| `welcome` | `seat`, `sessionToken`, `radminIp`, `state` | Entrega identidad del cliente y snapshot completo. |
| `state` | `state: TableState` | Snapshot autoritativo tras cualquier transición o vaciado de asiento. |
| `fx` | `actorSeat`, `kind`, `key`, `variant?`, `targetSeat?` | Dispara animaciones efímeras (lámpara, sorbo/recarga, timbre, gestos o gatito `0..12` en `targetSeat`). |
| `error` | `code`, `message` | Rechazo limpio de acción inválida o sala llena. |
