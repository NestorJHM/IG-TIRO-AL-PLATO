# Tiro al plato · VR

[Abrir en CodeSandbox](https://codesandbox.io/p/sandbox/github/NestorJHM/IG-TIRO-AL-PLATO/tree/master)

El enlace importa la rama `master` como sandbox web para editar y probar el juego en el navegador. CodeSandbox ha retirado la integración de repositorios; esta importación no mantiene una sincronización Git automática.

`sandbox.config.json` selecciona la plantilla `static` para que el navegador cargue los módulos y las URL de Three.js directamente. Si ya tenías abierto un sandbox anterior, vuelve a importar el proyecto para aplicar esta configuración.

Práctica con Three.js 0.126 y WebXR. Se necesita conexión para cargar Three.js.

El código usa archivos `.js` con `import` y `export`. El HTML los carga con `type="module"` y `package.json` declara `"type": "module"` para ejecutar las pruebas en Node.js. No hace falta instalar dependencias.

Desde esta carpeta:

```powershell
python -m http.server 8017 --bind 127.0.0.1
```

Abrir http://localhost:8017. Para probar en un visor desde otro dispositivo, servir mediante HTTPS o usar una conexión de desarrollo que proporcione un contexto seguro para WebXR.

La bienvenida permite introducir el nombre del jugador, elegir nivel y entrar en VR. Se juega con un visor real o emulado y dos mandos. Salir de la sesión VR pausa la partida y vuelve a mostrar la bienvenida.

Pulsa **S** o el gatillo para empezar. Antes de la primera tanda aparecen dos paneles grandes: **DIESTRO** y **ZURDO**. Apunta a uno con el mando y pulsa el gatillo. Diestro asigna la culata a la derecha y el guardamanos a la izquierda; zurdo invierte los papeles. La cuenta atrás espera a que ambos agarres estén sujetos. Después **¡PLATO!** parpadea tres veces en **1,5 segundos**: 0,25 s visible y 0,25 s oculto por parpadeo. Al terminar salen los platos. El aviso se repite al preparar cada tanda.

Al sujetar la escopeta por primera vez, su postura se calibra desde el hombro para que la proyección del cañón pase por el centro del visor. Los dos cañones quedan delante de la cámara y la culata entra desde el borde inferior del lado elegido. Después se conserva la puntería libre a dos manos. Se muestran manos y antebrazos de estilo sencillo en lugar de modelos de mandos: una mano rodea la empuñadura y la otra el guardamanos, acompañando la apertura de los cañones. Salir de VR vuelve a mostrar la bienvenida y pausa la partida; al volver a entrar se conserva el progreso y la mano elegida. Cada nuevo jugador vuelve a elegir.

La mano del guardamanos queda a unos 35 cm de la mano de la culata. La separación inicial de los mandos simulados es también de 35 cm.

## Partida

Elige el nivel antes de empezar: **Principiante** usa platos de **2,4 m** de diámetro, **Intermedio** de **1,6 m** y **Pro** de **1 m**. Son tamaños de juego ampliados para que se puedan ver y alcanzar en la escena. El tamaño visible también determina los impactos. El nivel se mantiene durante toda la partida.

Cada jugador juega **cinco tandas de dos platos**, una por cada ronda de dificultad: diez platos en total. Las velocidades y el abanico de elevaciones progresan por ronda. Hay dos cartuchos; se recarga manualmente antes de preparar otra tanda.

- Un plato: 1 punto.
- Dos platos con dos disparos acertados y sin recargar: 3 puntos **en total** por la tanda.
- Dos platos con un único disparo: 2 puntos, según la regla acordada de doble perfecto con dos disparos.
- Ovni: 5 puntos adicionales. Solo se puede cobrar una vez por aparición. No cuenta como plato ni como tanda.

Los resultados por jugador se conservan en la bienvenida durante la sesión de la página.

Los cuadros de diestro y zurdo están a 2,2 m y ocupan juntos el 50 % del ancho y del alto de la vista. Cartuchos y puntuación son más pequeños, quedan dentro de un margen seguro del visor y aparecen durante 3 segundos cuando cambia el estado de la partida. El aviso de cartuchos sigue visible si hace falta sujetar o cerrar el arma, y durante la recarga; la puntuación final se conserva a la vista. Ambos paneles mantienen el fondo transparente y la misma escala de texto.

Después de cada tanda aparece un recordatorio en la parte inferior: tres parpadeos en 1,5 segundos, con el mismo ritmo de «¡PLATO!». Si faltan cartuchos, recuerda recargar antes de pulsar el gatillo. Tras la última tanda invita a empezar una nueva partida. Durante el aviso se oculta el texto de ayuda inferior para que no se solapen. Al terminar vuelve «Botón Y/B: ayuda», con «Botón Y/B» en amarillo.

Todos los textos del juego usan **Press Start 2P**, una fuente pixelada incluida en `assets/fonts/` junto a su licencia SIL OFL. Se carga antes de dibujar los paneles para evitar que conserven una fuente de sustitución. Las texturas de los textos se muestran sin suavizado.

La ayuda de **Y/B o TAB** incluye la ilustración de agarre de `assets/images/vr-grip-guide.png`, con los dos mandos visibles en las manos y la escopeta virtual superpuesta. La imagen conserva sus proporciones; debajo aparece el resumen de controles para mandos físicos o teclado. Abrir la ayuda pausa la partida. Otra pulsación de Y/B o TAB la cierra y reanuda el juego.

## Controles

- **Y del mando izquierdo o B del derecho**: abre o cierra la ayuda y pausa o reanuda la partida. Mantener el botón pulsado no repite la acción.
- **TAB**: el mismo acceso a la ayuda desde el teclado.
- **S o gatillo de la culata**, en VR: empezar o preparar la siguiente tanda. Durante una tanda, el gatillo dispara.
- **R**: recargar.
- **Mandos físicos**: después de elegir lado, mantener pulsado el botón de agarre de ambos mandos, con una mano delante de la otra. El agarre es distinto del gatillo de disparo. La escopeta y sus manos virtuales aparecen cuando se detectan ambos agarres y una postura válida.
- **C**: recalibrar la escopeta en el hombro con los mandos físicos; deben seguir sujetos ambos agarres.
- **Recarga por gesto**: bajar el guardamanos manteniendo la orientación de la culata, esperar a que cargue y volver a subirlo para cerrar. Cerrar antes de tiempo cancela la carga.

Los movimientos bruscos reducen la mira y su cono real de dispersión. Los aciertos los aumentan. Tras fallar, el tamaño se congela hasta la siguiente tanda. Los límites, velocidades y ganancias son configurables.

La mira usa un aro amarillo grueso con contorno oscuro, un punto blanco y una cruz central. Se dibuja con contraste sobre el paisaje en VR. Su tamaño conserva la relación con la dispersión de los perdigones.

## Mandos VR con teclado

Pulsa **V** dentro de la sesión VR para activar **Mandos VR con teclado**. Se simulan los dos mandos y ambos agarres empiezan sujetos. Hace falta una sesión WebXR con visor real o emulado; esta opción sustituye a los mandos. Desactívala con V para volver a usar los mandos físicos y agárralos de nuevo.

| Tecla | Acción |
| --- | --- |
| S / Espacio | Empezar o preparar otra tanda; Espacio dispara durante la tanda |
| 1 / 2 | Elegir zurdo / diestro cuando aparecen los recuadros |
| Flechas | Apuntar y acompañar el movimiento con el guardamanos |
| G / H | Soltar o agarrar culata / guardamanos, de forma independiente |
| B | Mantener para abrir, esperar a que indique carga lista y soltar para cerrar |
| R | Recarga automática con apertura animada |
| C | Centrar los mandos y volver a sujetar ambos agarres |
| TAB | Ayuda dentro de VR y pausa |
| V | Alternar teclado y mandos reales |

B mueve el mando delantero respecto a la culata: usa el mismo detector de apertura, tiempo de carga y cierre que el gesto físico. Cerrar pronto cancela la carga. Las teclas no mueven mandos fuera de VR, y la ayuda y la pérdida de foco limpian las teclas mantenidas para evitar movimientos continuos involuntarios.

Al apuntar con las flechas o mover el visor, el apoyo se desplaza automáticamente en la misma dirección. C centra los mandos simulados. Ese acompañamiento automático no activa la recarga; su amplitud se ajusta en `KEYBOARD_VR.aimSupport`.

Con los mandos simulados por teclado, la escopeta y el apoyo también acompañan la mirada. C toma la orientación actual del visor como nueva postura de referencia. En Immersive Web Emulator, la cámara mantiene el horizonte derecho, limita la inclinación a **±75°** respecto al suelo y el giro horizontal a **±90°** desde el frente, un recorrido total de **180°**. Los límites no se aplican al seguimiento de un visor real.

El anillo blanco del origen pertenece a la capa 3D de Immersive Web Emulator. Durante la sesión se oculta para que no siga desplazándose sobre la vista limitada del juego. `EMULATED_VIEW.hideOriginIndicator` permite volver a mostrarlo. Al salir se restaura su visibilidad anterior. La detección usa los controles que expone la extensión; si una versión no los expone, no se modifica su capa.

## Configuración

Los parámetros ajustables están en **src/config.js**:

| Constante | Parámetros |
| --- | --- |
| `ARCADE` | Jugador inicial, tandas por ronda, platos por tanda, puntuación, dificultad y tiempo de preparación |
| `LEVELS` | Niveles disponibles y diámetro del plato en metros |
| `SHOTGUN` | Cartuchos, recarga, dispersión, perdigones, retroceso y efectos |
| `AIM` | Encogimiento por movimiento, crecimiento por acierto, límites y congelación tras fallo |
| `CONTROLS` | Teclas y sus etiquetas |
| `KEYBOARD_VR` | Teclas, posturas de los mandos simulados, velocidades, límites de movimiento y apertura |
| `EMULATED_VIEW` | Límites de la cámara del visor emulado y visibilidad de su indicador de origen |
| `RETICLE` | Colores, grosor del aro, contorno, punto y cruz central |
| `PLAYER`, `PLAYER_POSITION`, `DOCK` | Posición del jugador, pantalán y separación calculada a un metro de su extremo |
| `TWO_HAND` | Distancias de agarre, ángulos y tolerancias del gesto |
| `AIM_ALIGNMENT`, `HAND_SELECTION` | Calibración del cañón al centro del visor y paneles de elección de mano |
| `UFO` | Intervalos, velocidad, sentido aleatorio, altura, tamaño y aspecto |
| `FLIGHT`, `MACHINE`, `LAKE` | Física, máquina y superficie de caída |
| `CLAY_MODEL`, `GUN_MODEL` | Perfiles, relieves, dimensiones y materiales de los modelos |
| `GUN_VIEW`, `VIRTUAL_HANDS` | Posición desde el hombro, separación de la cámara, agarres, dedos, antebrazos y colores |
| `HUD`, `VR_HELP`, `VISUAL`, `SCENERY` | Cartuchos, puntuación, ayuda inmersiva, iluminación, sol, agua, vegetación y paisaje |

El número de rondas se deriva del array `ARCADE.rounds`. Cada entrada tiene `tandas: 1`; cambiarlo a `5` en las cinco entradas produciría 25 tandas de dos platos, sin cambiar la lógica del juego.

## Comprobaciones

```powershell
npm test
npm run test:integration
```

Las pruebas de integración necesitan Internet y usan Three.js oficial en archivos temporales. Comprueban los modelos, los impactos con mandos y teclado, los agarres independientes, la recarga B abrir/cargar/cerrar, la elección de lado, las pausas, la vuelta a mandos físicos y la pausa al salir de VR. También comprueban los tamaños e impactos de cada nivel, el aviso previo al lanzamiento, la transparencia de cartuchos y la fuente pixelada. La comodidad del gesto y el encuadre final de VR deben comprobarse en el visor.

`tests/pose-preview.html` permite inspeccionar únicamente el modelo desde la cámara, invertir los agarres y abrir la escopeta. Es una herramienta visual de desarrollo independiente del juego.

`tests/keyboard-vr-preview.html` renderiza el controlador de disparo real con una sesión XR simulada para revisar la mira, la selección de lado, los agarres y las teclas sin visor. Es una herramienta de desarrollo con blancos estáticos, independiente de la partida principal.

## Organización del código

- `main.js` arranca la escena y conecta el bucle de animación.
- `app.js` coordina la partida y la sesión VR.
- `game.js` guarda las reglas y la puntuación; `vr-session.js` guarda la sesión, la pausa y la mano elegida.
- `controls.js` recoge teclado y mandos; `shooting.js` calcula la postura del arma y resuelve los disparos.
- `weapon.js` construye la escopeta; `shot-effects.js` dibuja las trazas y los fragmentos.
- `interface.js` actualiza el HTML; `vr-panels.js` dibuja los paneles del visor; `messages.js` prepara los mensajes.
- `plates.js` gestiona lanzamientos, trayectorias e impactos de los platos.
- `player-scene.js` prepara cámara, luces y renderizador.
- `emulated-view.js` limita la inclinación y mantiene el horizonte derecho en el emulador.

Las pruebas de `tests/` forman parte del proyecto. La configuración de CodeSandbox sigue usando la plantilla estática.
