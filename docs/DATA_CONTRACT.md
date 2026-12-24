# Contrato de datos — Blood · El pulso

Este archivo es la interfaz entre el motor Blood (`src/`) y la capa visual (`web/`).
El motor decide la simulación; la capa visual solo dibuja e interpreta los datos. No se
duplican constantes de simulación en JS: todo lo necesario viaja en `BLOOD_PULSE`.

## Salida

El entry `pulso.main` lee `web/template.html`, `web/style.css` y `web/app.js`, y escribe:

- `site/index.html` — HTML único y autocontenido (CSS, JS y datos incrustados).
- `site/pulse.json` — el mismo objeto de datos, JSON compacto.

La página no debe pedir nada por red: ni fuentes, ni imágenes, ni scripts, ni fetch.

## `window.BLOOD_PULSE`

Objeto JSON con estas claves y tipos (claves en `snake_case`; las listas del ejemplo están abreviadas):

```json
{
  "width": 1600,
  "height": 900,
  "bpm": 80,
  "frame_ms": 20,
  "frames": 150,
  "duration_ms": 3000,
  "loop_x": 1800,
  "margin": 100,
  "lane_gap": 55,
  "vessel_half_width": 200,
  "cell_count": 64,
  "track": [{"x": -100, "y": 413}],
  "cells": [{"radius": 13, "lane": -3, "speed": 48, "phase": 41, "tone": 0}],
  "positions": [-59, 274],
  "pulse": [80],
  "ecg": [0]
}
```

### Geometría

- Espacio de diseño: `1600 × 900` px.
- `track`: 37 puntos de la línea central del vaso, de x = -100 a x = 1700 en pasos de 50.
  Es una curva suave que el renderer puede recorrer; su `y` es la línea central del vaso.
- Cada glóbulo vive en `(x, y)` con `y = centerline(x) + lane * lane_gap`, dentro del vaso de
  semiancho `vessel_half_width`. `lane` va de -3 a 3.
- `positions`: array plano, frame-major: para el fotograma `f` y la célula `i`,
  índice `((f * cell_count + i) * 2)` = x, `+1` = y. Píxeles de diseño redondeados a entero.
  Debe tener `frames * cell_count * 2` enteros (19 200). La posición en x de la célula `i`
  en el fotograma `f` es `x = ((phase + speed * f) mod loop_x) - margin` con enteros.
- Las células se mueven en x y dan la vuelta en `loop_x`; `x` puede quedar en `[-margin, width + margin)`.
  En el fotograma 0 y tras 150 fotogramas cada célula debe estar en la misma posición: el bucle
  de 3 s cierra exacto (80 BPM = 4 latidos, 4 × 750 ms).
- El renderer debe detectar el salto de wrap (|x1 - x0| > loop_x / 2) y no interpolar a través
  de la pantalla; puede ocultar la célula en ese salto.

### Células

Cada objeto de `cells` tiene:

- `radius`: 8..18 (px de diseño).
- `lane`: entero -3..3.
- `speed`: px de diseño **por fotograma** (50 fps), múltiplo de 12 y positivo (12..60);
  150 fotogramas × speed cierran el bucle porque 150 × 12 = 1800.
- `phase`: 0..1799.
- `tone`: 0..2; el renderer mapea cada tono a su paleta.

El orden de `cells` es el mismo que usa `positions`.

### Pulso y ECG

- `pulse`: 150 enteros 0..1000, uno por fotograma, con la envolvente del latido.
- `ecg`: 300 enteros con signo (dos muestras por fotograma, 10 ms), con una forma reconocible
  de ECG a lo largo de los 4 latidos (P, QRS, T). El renderer decide la escala visual.

La simulación es determinista: sin reloj ni aleatoriedad. Solo la prueba de propiedad usa la
semilla del framework de tests.

## Plantilla

`web/template.html` debe contener exactamente una vez cada marcador:

- `{{STYLE}}` dentro de `<style>`.
- `{{DATA}}` dentro de un `<script>`; se sustituye por `window.BLOOD_PULSE = <json>;`.
- `{{SCRIPT}}` dentro de un `<script>` al final del `<body>`.

`compose_html` elimina los tres marcadores. El HTML final no debe contener `{{` ni `}}` como
marcadores pendientes. `web/style.css` y `web/app.js` no deben contener esos marcadores.

`app.js` es un script clásico (sin `import` ni `type="module"`) para que funcione con
`file://`. Debe ser tolerante a datos ausentes (mostrar un mensaje, no romper la página) y
arrancar sin depender de que el canvas exista.

## Controles y accesibilidad mínimos de la capa visual

- Botón de pausa/reanudar, velocidad 0.5×/1×/2× y toggle “Radiografía”.
- La animación se pausa cuando el hero sale de pantalla y respeta `prefers-reduced-motion`
  (empieza pausada con un fotograma representativo, y se puede reanudar a mano).
- Controles con etiqueta accesible y foco visible; contenido comprensible sin canvas.
- Sin dependencias externas; fuentes del sistema.
