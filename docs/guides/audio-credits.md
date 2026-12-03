# Sonidos del gatito: fuentes y mezcla

El miau proviene de **Technopeasant**, [Baby Animals - Sounds Pack](https://opengameart.org/content/baby-animals-sounds-pack), y el ronroneo de **Worldsday**, [Cat Purring en Freesound](https://freesound.org/people/Worldsday/sounds/449926/), descargado desde su [publicación en Pixabay](https://pixabay.com/sound-effects/nature-cat-purring-68797/). El pack del miau y la grabación original del ronroneo están publicados con licencia [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); se editaron para PrettyDecision.

- **Miau al arrojar (`client/assets/sfx_cat_meow.mp3`)**: `Meow.ogg` del pack de animales, duración decodificada de **0,934 s**. Entrada de `10 ms`, salida de `90 ms`, mono a `44,1 kHz`, MP3. Ganancia del archivo `0,314625` y ganancia en el juego `0,42`.
- **Ronroneo al acariciar (`client/assets/sfx_cat_pet.mp3`)**: `Cat Purring` de Worldsday, fragmento de `2,00..4,00 s`, duración decodificada de **2 s**. Filtro pasaaltos de `25 Hz`, entrada de `30 ms`, salida de `150 ms`, mono a `44,1 kHz`, MP3. Ganancia del archivo `0,289086` y ganancia en el juego `0,45`.

La mezcla final del miau mantiene aproximadamente el nivel medio de la versión suave anterior y su pico es menor. El ronroneo mantiene aproximadamente su nivel medio anterior. Estas mediciones incluyen la ganancia aplicada por `RetroAudio`; el volumen percibido también depende del equipo y del volumen del sistema.

Hay una sola reproducción de gatito activa por cliente, compartida entre ambos peluches y entre miau y ronroneo. Los nuevos pedidos se descartan mientras termina el actual, aunque las animaciones continúan. Los eventos recibidos con el contexto de audio suspendido se descartan mientras se intenta desbloquearlo, sin reproducirse después.

Los archivos se precargan al desbloquear el audio. Si todavía no están disponibles o fallan, se usa un respaldo sintetizado inmediato: miau breve o ronroneo de `2 s`, con la misma exclusión entre sonidos y sin repetir el evento al terminar la carga. Al apagar `Efectos` o destruir el cliente se detiene y limpia el sonido activo. Los demás SFX conservan su mezcla y reproducción.
