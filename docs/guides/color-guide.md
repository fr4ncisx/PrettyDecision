# Guía de Colores 16-Bit: Dorado Retro

Paleta de referencia para una mesa íntima iluminada con luz cálida. El lienzo lógico actual es `1920x1080` y se adapta a la ventana de escritorio. Los colores de esta guía orientan el diseño; las texturas PNG contienen variaciones propias y no todos los nombres de la guía son tokens definidos en código. Consultá `client/src/art/pixelSprites.ts` y `client/src/styles/main.css` para los valores efectivos de texturas procedurales y HUD.

## 1. Principios de Color

- **Hue-shifting cálido**: las sombras bajan hacia café-púrpura profundo (`#0f0907` / `#231411`) y las luces suben hacia crema-ámbar (`#fff3d6` / `#f5c26b`); nunca uses negro puro (`#000000`) ni blanco puro (`#ffffff`).
- **Saturación controlada**: el granito y los fondos permanecen en saturación media-baja para que las paletas **`SÍ`**, **`NO`**, el **papel crema** y los **brazos** sean el foco inmediato.
- **Legibilidad sin color único**: el verde salvia y rojo terracota se acompañan siempre de la etiqueta explícita `SÍ` / `NO` y silueta física independiente.

## 2. Tokens Hexadecimales por Material

### Entorno, Granito y Controles

La tapa lisa de granito gris oscuro natural satinado presenta grano cristalino isotrópico sal y pimienta sin relieve en el borde ni vetas de mármol negro; alrededor asoma el suelo de parqué cuadrado con marco perimetral, aspas diagonales y desgaste natural en tonos marrones de madera. La lámpara hongo usa vidrio ámbar y bronce que contrastan con la piedra oscura. La iluminación cálida de la lámpara se superpone al fondo estático con alfa moderado. La interfaz usa tipografía pixel retro arcade empaquetada en local (`Silkscreen` y `Pixelify Sans`) en paneles de bronce oscuro con remaches dorados y scanlines CRT sutiles, bordes dorados y texto crema; el foco conserva acentos ámbar luminosos. Las texturas procedurales conservan sus propios tonos de madera.

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `void_bg` | `#0f0907` | Fondo del viewport fuera del área 16:9 y viñeta profunda |
| `ui-panel` | `#282117` | Fondos de paneles y placas de jugadores |
| `ui-raised` | `#49371d` | Superficies de botones secundarios |
| `ui-border` | `#b58a3f` | Bordes de controles y placas |
| `ui-surface` | `#1e1a13` | Superficies interiores |
| `brass_dark` | `#7d5622` | Referencia para sombras de bronce y placas |
| `brass_light` | `#e0ab4f` | Reflejo metálico en timbre, lámpara y placas |

### Luz de Vela / Lámpara y Taza

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `amber_core` | `#fff1c4` | Llama/filamento y brillo especular |
| `amber_glow` | `#f2b04c` | Halo cálido sobre la mesa y dithering radial |
| `ceramic_dark` | `#7a6e65` | Sombra de la taza de café/té |
| `ceramic_light` | `#dfd3c3` | Cuerpo claro de la taza y plato |
| `coffee_fill` | `#2d1810` | Líquido interior y vapor tenue (`#e8dfd1` al 40%) |

### Paletas `SÍ` y `NO`

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `yes_shadow` | `#2e5438` | Borde inferior y sombra de la paleta `SÍ` |
| `yes_base` | `#4d8254` | Cuerpo principal verde salvia |
| `yes_hi` | `#7eb37b` | Bisel superior y estado hover/seleccionado |
| `no_shadow` | `#6e2724` | Borde inferior y sombra de la paleta `NO` |
| `no_base` | `#ad423c` | Cuerpo principal rojo terracota |
| `no_hi` | `#d96b62` | Bisel superior y estado hover/seleccionado |
| `paddle_text` | `#fff4df` | Texto `SÍ` / `NO`: contraste teórico aproximado 4,15:1 sobre `yes_base` y 5,32:1 sobre `no_base`; verificar el resultado renderizado y su tamaño antes de afirmar conformidad. |

### Papel y Tinta

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `paper_shadow` | `#b8a487` | Doblez, sombra sobre la mesa y dorso boca abajo |
| `paper_base` | `#ead9be` | Hoja crema cálida |
| `paper_hi` | `#f7ebd4` | Borde iluminado y área de lectura abierta |
| `ink_text` | `#261a14` | Tinta carbón oscura para notas escritas a mano |
| `ink_muted` | `#6b5344` | Líneas pautadas suaves y sello del dorso |

### Brazos Masculino y Femenino

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `skin_shadow` | `#9e6b4f` | Sombra bajo antebrazo y dedos |
| `skin_base` | `#cf9776` | Tono cálido principal |
| `skin_hi` | `#ecc0a1` | Nudillos y borde superior iluminado |
| `male_sleeve_dark` | `#2b3842` | Puño arremangado azul pizarra oscuro |
| `male_sleeve_light` | `#455a69` | Pliegue iluminado de manga masculina |
| `female_sleeve_dark` | `#7d3d35` | Tejido terracota suave oscuro |
| `female_sleeve_light` | `#b56256` | Puño acogedor de manga femenina |


### Bandejas y Franja de Adiviná quién

Bastidor y marcos comparten plástico azul `#2454b4` para `host` o rojo `#d44227` para `guest` (definidos en `GUESS_WHO_TRAY_COLORS` dentro de `client/src/scenes/guessWhoLayout.ts`). Los cantos usan `#142b68` y `#842818`, y los brillos `#6086e0` y `#f87542`. La tarjeta interior y su banda de nombre usan `#fff8e8` con texto `#17202c`. El azul y el rojo no son la única señal: la orientación, los rostros propios y los dorsos del rival distinguen los lados. La franja central de controles (`.guess-who-control-card`) usa fondo bronce oscuro (`rgba(28, 22, 15, 0.94)`) con borde `ui-border` (`#b58a3f`), mensajes de turno en `amber_core` (`#fff1c4`) e historial en `#dfcfad`.
