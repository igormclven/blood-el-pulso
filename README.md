# Blood · El pulso

Una guía visual e interactiva para entender **Blood** desde cero.

Repositorio: [github.com/igormclven/blood-el-pulso](https://github.com/igormclven/blood-el-pulso)

Blood es un lenguaje de sistemas (pre-alpha, versión usada aquí: `0.0.21`) que compila a código nativo y WebAssembly. Este repo contiene un programa Blood pequeño que **simula un torrente sanguíneo** y **genera la página web** que estás a punto de abrir: una animación de 64 glóbulos rojos, ondas de pulso y un ECG, acompañada de la explicación de cómo está construido.

![Captura de Blood · El pulso](docs/preview.png)

## Ábrela

```sh
cd blood-el-pulso
xdg-open site/index.html
# o, si prefieres: firefox site/index.html
```

`site/index.html` es un único archivo autocontenido: no carga recursos de red (ni fuentes, ni scripts, ni imágenes remotas) y no necesita servidor; los únicos enlaces externos están en el texto y solo se abren si los pulsas. Si prefieres no abrirla, `site/pulse.json` contiene los datos crudos que Blood generó.

> La página ya está generada en `site/`. La animación la dibuja un canvas con JavaScript; la **simulación, los datos y el ensamblado del HTML** los produce Blood (ver más abajo).

## Qué vas a ver

- **El torrente** — 64 glóbulos rojos recorriendo un vaso curvo, 4 latidos en un bucle de 3 segundos (80 BPM).
- **Controles** — pausa/reanudar, velocidad 0.5× / 1× / 2× y **Radiografía**, que superpone el nombre de las piezas del programa sobre la animación.
- **Cómo late** — el recorrido real que va de editar un `.blood` a esta página.
- **Anatomía** — seis fragmentos de código Blood de este mismo repo, explicados.
- **Pruébalo** — los comandos para regenerar y probar.
- **Retos** — cambios pequeños para que toques el código y veas el efecto.

## Cómo está construido

```text
blood-el-pulso/
  LICENSE                 MIT + NO CLAUDE (MITNC-1.0)
  package.blood          manifiesto del paquete (entry: pulso.main)
  src/
    pulso.blood          simulación determinista: células, pista, posiciones, pulso, ECG
    render.blood         compone y escribe site/index.html y site/pulse.json
    main.blood           entry: lee web/, simula, escribe, resume
    pulso_tests.blood    invariantes y prueba de propiedad
    render_tests.blood   composición pura y escritura en un sistema de archivos de prueba
  web/
    template.html        estructura y textos de la página
    style.css            el aspecto visual
    app.js               canvas, controles y accesibilidad
  site/
    index.html           la página generada (se abre en el navegador)
    pulse.json           los datos generados
  docs/DATA_CONTRACT.md  el contrato entre Blood y la capa visual
```

El flujo es:

1. **Blood simula.** `src/pulso.blood` describe 64 células y calcula sus posiciones fotograma a fotograma (150 fotogramas × 20 ms = 3 s), con una curva para el vaso, un pulso y un ECG. La x se calcula con enteros: `x = ((phase + speed · f) mod 1800) - 100`, con `speed` en píxeles por fotograma. Así el bucle de 150 fotogramas cierra exacto y la simulación es reproducible bit a bit.
2. **Blood serializa.** `@derive(std.Json)` hace que `Simulation` se pueda escribir como JSON sin código a mano.
3. **Blood ensambla.** `src/render.blood` lee `web/template.html`, `web/style.css`, `web/app.js` y sustituye tres marcadores (`{{STYLE}}`, `{{DATA}}`, `{{SCRIPT}}`). El resultado es un único `site/index.html` sin dependencias.
4. **JavaScript dibuja.** `web/app.js` recibe `window.BLOOD_PULSE` (el mismo objeto de `site/pulse.json`) y pinta el canvas. Además se pausa al salir de pantalla, respeta `prefers-reduced-motion` y funciona sin canvas.

## Las ideas de Blood que verás en el código

- **Datos con forma (`struct`, `Vec`) y `@derive`** — `pub struct Cell`, `pub struct Simulation`, `@derive(std.Json)`. Los fallos recuperables que declaras son valores (`fails`); los traps de runtime, como un índice fuera de rango, siguen siendo traps.
- **Ownership sin recolector de basura** — cada valor tiene un dueño. Las funciones reciben préstamos por defecto, `mut` para modificar y `move` para quedarse con el valor. Verás `cells` prestadas para calcular `positions` y luego movidas dentro de `Simulation`.
- **Efectos visibles (`needs`) y servicios sustituibles (`provide`)** — una función declara que necesita `std.sys.Fs`. En tests, `provide { std.sys.MemFs }` cambia el disco real por uno en memoria.
- **Fallos explícitos (`fails`, `?`, `try/catch`)** — si falta `web/template.html`, el `?` propaga el `std.sys.IoError` y `main` imprime un mensaje claro y devuelve 1.
- **Pruebas deterministas y prueba de propiedad** — `test "..."` comprueba invariantes; un test `(seed: u64, mut random: std.Tape)` se ejecuta con semillas y, si falla, Blood encoge el caso hasta un ejemplo mínimo.
- **Compilación por store** — `blood` guarda resultados en `.blood/` (aquí `.blood/store-main`) y reutiliza trabajo entre ejecuciones. El store está en `.gitignore`.
- **La página la escribe Blood** — `compose_html` sustituye los tres marcadores de `web/template.html`; si `web/` no está, `blood run` falla con un mensaje en español en vez de generar una página rota.

## Pruébalo

```sh
# dentro de blood-el-pulso

blood test                 # invariantes y pruebas del motor
blood test --seeds 0:100   # prueba de propiedad con más semillas
blood run                  # regenera site/index.html y site/pulse.json
blood check                # tipos, ownership y efectos
blood lint                 # lints de correctitud, rendimiento e idioms (los de nombres se activan con el lexicon)
```

Si editas `web/`, no hace falta recompilar nada a mano: vuelve a ejecutar `blood run` y recarga la página.

## Retos

Cada reto es un cambio pequeño en un archivo concreto. Después de tocar, corre `blood test` y `blood run`, y recarga `site/index.html`. Los tests fijan el contrato del demo (80 BPM, 64 células, 3 s): si cambias uno de esos valores, actualiza también el contrato y las expectativas; los fallos de test te dicen justo qué asumía.

| Reto | Dónde | Qué cambiar |
| --- | --- | --- |
| Un corazón más rápido | `src/pulso.blood` | Cambia `BPM`. A 120 BPM en 3 s hay 6 latidos, no 4: actualiza el contrato y los tests que fijan 4 (o elige 2 s si quieres conservar 4). |
| Más glóbulos | `src/pulso.blood` | Aumenta `CELL_COUNT`; la regla de `build_cells()` reparte solos radios, carriles, velocidades, fases y tonos. Actualiza el contrato y los tests que fijan 64 células y 19 200 posiciones. |
| Otro color | `web/app.js` | Cambia la paleta de `tone` (tres tonos 0..2) para los glóbulos. |
| Un vaso distinto | `src/pulso.blood` | Cambia la curva de `centerline(x)`; el track y las posiciones la siguen. |

## Qué no muestra este demo

- No ejecuta el compilador dentro del navegador: la página es el **resultado** de un programa Blood, y el navegador solo dibuja sus datos.
- No usa `pkg/ui` (UI nativa) ni WebAssembly. Blood puede ambas cosas; aquí buscamos una página que se abra con doble clic.
- No muestra concurrencia, red, FFI ni los bordes de ownership del compilador. Si quieres seguir: `blood guide` imprime un mapa, `blood guide language` la sintaxis, y la skill instalada en `~/.agents/skills/blood` enseña el resto.

## Avisos

Blood `0.0.21` es pre-alpha: la sintaxis y las APIs cambian. Este repo fija la versión con `toolchain: "0.0.21"` en `package.blood`. **No uses** la criptografía ni TLS de Blood en producción (no están auditados). El repositorio oficial es [anomalyco/blood](https://github.com/anomalyco/blood).

## Licencia

[Licencia MIT + NO CLAUDE (MITNC-1.0)](LICENSE). Copyright (c) 2026 igormclven. `SPDX-License-Identifier: LicenseRef-MITNC-1.0`.

Permite usar, copiar, modificar y redistribuir el trabajo con atribución, pero excluye de la concesión a Anthropic, PBC y sus afiliados, tal como define [LICENSE](LICENSE). Es una licencia *source-available*, no OSI Open Source ni FSF Free Software (la definición de open source no permite exclusiones dirigidas a una organización concreta). El texto de la licencia es la MITNC-1.0 publicada por [The Shop](https://github.com/the-shop/mitnc).

## Créditos

Hecho con Blood `0.0.21` sobre una máquina Linux x86-64. La paleta, los textos y la animación son parte de este ejemplo; el lenguaje es de sus autores.
