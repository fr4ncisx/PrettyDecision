# Guía de Diseño y Dirección Visual (`1920x1080` Full HD Retro)

Lineamientos de composición, perspectiva, separación entre Phaser y React, siluetas, animaciones y experiencia de usuario en español rioplatense.

## 1. Lienzo, Resolución y Regla de Escritorio

- **Resolución lógica interna**: `1920x1080` píxeles (relación 16:9 Full HD con antialias activado para bordes limpios).
- **Escalado en navegador**: `Phaser.Scale.FIT` centrado dentro de `100dvw x 100dvh` con fondo `void_bg` (`#0f0907`) y `overflow: hidden`.
- **Restricción de escritorio**: pensado para mouse y teclado físico; en dispositivos táctiles se bloquea desde React antes de instanciar Phaser.

## 2. Separación Phaser vs Capa HUD React

- **Canvas Phaser (`1920x1080`)**: madera de nogal, lámpara de bronce/ámbar orientada al centro con cuerdita móvil y cono de luz suave, set individual por jugador (**taza + jarra volcando café** o **mate con bombilla + yerba + termo cebando**), timbre de bronce, paletas **`SÍ`** / **`NO`**, brazos masculino/femenino en diagonal relajada (`±15°`), papel boca abajo/revelado, lápiz, placas de apodo, corazón flotante y **13 peluches gatito**.
- **Capa React (`pointer-events: none` global, `auto` en controles)**:
  - Barra superior compacta: estado del asiento contrario (`En línea` / `Asiento vacío`), turno actual en voseo rioplatense y chip de ronda.
  - Barra inferior compacta: acciones de turno (`Pasar pregunta`, `Nueva ronda`, `Escribir nota`, `Mostrar en mesa`, `Guardar en secreto`), `Tirar gatito`, acciones rioplatenses (`Hacer toc-toc`, `Mover dedos`, `Saludar`, `Aplaudir`, `Chocar los 5`, `Mandar corazón`, `No sé`) y audio (`Efectos`, `Música`).
  - Diálogos `<dialog>` nativos (`LobbyDialog` en wizard adaptable de 3 pasos sin preselección —o 2 pasos asignando el género libre al segundo jugador— y `NoteDialog`).

## 3. Composición y Orientación Exacta (`1920x1080`)

- **Columna izquierda**: placa superior `(180, 146)`, aterrizaje de peluche arriba `(200, 268)`, lámpara volteada hacia la mesa `(212, 496)` con cuerdita en `(180, 474)` y cono de luz dirigido a la zona central, aterrizaje de peluche abajo `(200, 772)`, placa inferior `(180, 914)`.
- **Columna derecha**: bebida superior (`(1712, 268)` taza o set mate `(1654, 286)` + termo `(1846, 234)` + yerba Playadito `(1796, 372)`), timbre `(1488, 540)` y bebida inferior (`(1712, 816)` taza o set mate `(1654, 796)` + termo `(1846, 668)` + yerba Playadito `(1796, 862)`).
- **Centro y paletas**: paletas en `x = 716` (`SÍ`) y `x = 1204` (`NO`), papel central en `(960, 540)` y brazos entrando en diagonal (`scale: 0.85`, `±15°`) sin tapar las paletas ni las bebidas.

## 4. Diseño de Brazos (Solo Brazos, Sin Rostros)

- **Masculino**: antebrazo algo más ancho, manga azul pizarra con pliegues y muñeca limpia **sin reloj**.
- **Femenino**: antebrazo estilizado, puño de suéter terracota y pulsera dorada fina únicamente en el brazo izquierdo.
- **Presencia en mesa**: si el otro jugador cierra la ventana, sus manos, su taza y sus paletas desaparecen hasta que alguien vuelva a sentarse.

## 5. Diseño Sonoro Retro

- **Foley cálido**: sorbo realista retro y llenado gradual de café, clic mecánico de cuerdita de lámpara, campanita de bronce, roce de papel, golpes de madera y maullido retro al lanzar el peluche gatito.
- **Música ambiental opcional**: acordes suaves tipo lo-fi activables desde `Música`.
