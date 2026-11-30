# Guía de Colores 16-Bit: Nocturno Cálido

Paleta diseñada para una mesa íntima iluminada con luz cálida de lámpara/vela, manteniendo jerarquía visual clara y alta legibilidad en `480x270`.

## 1. Principios de Color

- **Hue-shifting cálido**: las sombras bajan hacia café-púrpura profundo (`#0f0907` / `#231411`) y las luces suben hacia crema-ámbar (`#fff3d6` / `#f5c26b`); nunca uses negro puro (`#000000`) ni blanco puro (`#ffffff`).
- **Saturación controlada**: la madera y los fondos permanecen en saturación media-baja para que las paletas **`SÍ`**, **`NO`**, el **papel crema** y los **brazos** sean el foco inmediato.
- **Legibilidad sin color único**: el verde salvia y rojo terracota se acompañan siempre de la etiqueta explícita `SÍ` / `NO` y silueta física independiente.

## 2. Tokens Hexadecimales por Material

### Entorno y Madera de la Mesa

| Token | Hex | Uso |
| :--- | :--- | :--- |
| `void_bg` | `#0f0907` | Fondo del viewport fuera del área 16:9 y viñeta profunda |
| `wood_shadow` | `#24140e` | Contorno de tablas, vetas profundas y sombra proyectada |
| `wood_base` | `#3d2318` | Superficie base de nogal en zona media |
| `wood_mid` | `#573322` | Tablas iluminadas en el centro de la mesa |
| `wood_hi` | `#744730` | Brillo de veta y borde frontal iluminado |
| `brass_dark` | `#7d5622` | Sombra de timbre, hebilla de reloj y placas |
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
| `paddle_text` | `#fff4df` | Tipografía pixel `SÍ` / `NO` (contraste > 4.5:1 sobre base) |

### Papel Privado y Tinta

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
