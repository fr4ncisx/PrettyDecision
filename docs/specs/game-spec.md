# Spec Funcional: PrettyDecision

Especificación modular y ligera del comportamiento observable del juego (sin ceremonia SDD).

## 1. Roles, Apodos y Asiento Vacío

- **Jugadores**: exactamente 2 asientos (`host` y `guest`). Un tercer cliente recibe rechazo de sala llena.
- **Wizard de ingreso inteligente**: flujo en 3 pasos sin preselección (`1. Tu apodo`, `2. Género`, `3. Tu bebida`) cuando ambos lugares están libres; si el primer jugador ya entró, el segundo tiene el género disponible asignado automáticamente y pasa directo de `Apodo` a elegir bebida (`Mate` o `Café`).
- **Cierre de ventana (Asiento vacío)**: si uno de los jugadores cierra la pestaña o desconecta, su asiento pasa al instante a **`Asiento vacío`**, ocultando sus manos, su bebida (`taza` o `mate/termo/yerba`) y sus paletas, liberando su género y reiniciando la ronda en espera de otro jugador.
- **Plataforma y lienzo**: exclusivo de escritorio (`pointer: fine` y `hover: hover`), ocupando `100dvw x 100dvh` sin scroll vertical ni horizontal.

## 2. Máquina de Estados del Turno

Las preguntas se realizan externamente por voz en **Discord**. El juego gestiona la respuesta física y el pase del turno en español rioplatense:

1. `waiting_peer`: un jugador ya ingresó y espera al otro en un asiento libre sin paletas sobre la mesa.
2. `answering`: en **Ronda 1**, quien eligió **Masculino** hace la pregunta y quien eligió **Femenino** responde primero con su paleta **`SÍ`** o **`NO`**. Las paletas propias aparecen solo cuando es tu turno; del rival no se muestran paletas en reposo sino únicamente la paleta levantada cuando responde.
3. `deciding_pass`: tras levantar paleta, se abre en el centro una ventanita flotante no bloqueante (minimizable arriba) para decidir sin mezclarse con la barra inferior de gestos:
   - **"Pasar pregunta"**: desliza un papel **boca abajo** hacia el otro jugador (`phase = 'passed_answering'`), ocultando también la paleta elegida del primer jugador para que solo quien tiene el turno actual vea paletas sobre la mesa.
   - **"Nueva ronda"**: se ocultan las paletas, se limpia la mesa y alterna quien pregunta y quien responde primero en Ronda 2+.
4. `passed_answering`: el receptor recibe la ventanita flotante centrada con **"Leer nota"** y **"Cerrar ronda"** (habilitado tras elegir paleta), mientras ve únicamente sus paletas **`SÍ`** / **`NO`**.
5. `round_complete`: la ventanita arranca minimizada arriba como píldora con **"Nueva ronda"** para no tapar la nota revelada al centro; se mantiene levantada únicamente la paleta elegida del último jugador que respondió hasta iniciar nueva ronda.

## 3. Regla Estricta de Privacidad del Papel

- El borrador de la nota privada (`max 160` caracteres) vive únicamente en memoria del cliente que escribe.
- Ningún paquete WebSocket transmite el texto mientras está `boca abajo`, ni cuando se elige **"Guardar en secreto"**.
- Solo el evento explícito `paper:close` con `action: 'reveal'` incluye `noteText`.

## 4. Interactividad y Ambiente Sincronizado

- **Lámpara con cuerdita (`lamp`)**: orientada hacia la mesa con cono de luz cálido; al clickear tira de la cuerdita metálica hacia abajo antes de encender/apagar.
- **Café individual (`mug:sip`)**: taza propia que solo vos podés clickear (niveles `3..0` con sonido de sorbo retro). Cuando queda vacía, otro clic inclina una jarra volcando café visible mientras se vuelve a llenar lentamente.
- **Mate individual (`yerba:pour` -> `termo:cebar` -> `mate:sip`)**: set con **mate con bombilla pico de loro**, **termo** y paquete real **Playadito**. Sigue orden estricto: primero yerba seca, luego termo con agua caliente. Tras **2 cebadas completas (6 sorbos)** la yerba queda **lavada** y un clic en el mate lo vacía para renovar con yerba fresca.
- **Timbre (`bell`)**: suena y vibra visualmente en ambos clientes.
- **Peluche gatito por lado (`table:throw_cat` y `table:pet_cat`)**: botón **"Tirar gatito"** que elige al azar uno distinto entre **13 peluches** (incluidos gris y azul ruso de ojos verdes), sale desde el borde del lanzador y **permanece en el lado del receptor** sin quitar el gatito propio del otro lado; cualquiera de los dos gatitos en mesa puede clickearse para comprimirse con rebote y sonido real CC0 suave (`meow` al lanzar, ronroneo/chirp corto al acariciar) sincronizado en ambas pantallas (si un jugador se desconecta, ambos lados se limpian).
- **Ejecución continua fuera de foco**: el motor usa temporizador fijo (`forceSetTimeOut`) y mantiene el juego activo al cambiar de ventana para evitar pausas o colas de animaciones pendientes.
- **Acciones rioplatenses**: `Hacer toc-toc`, `Mover dedos` (vaivén con flexión de dedos sin golpear madera), `Saludar`, `Aplaudir`, `Chocar los 5` (palma 3/4 levantada esperando ~2.6s a que el otro jugador choque palma con palma al centro), `Mandar corazón` (ambas manos palma arriba al centro) y `No sé` (manos palma arriba abiertas con texto *paraguita*) sincronizados sobre brazos y mesa.
- **Audio local**: botones independientes `Efectos` y `Música` en la barra HUD.
