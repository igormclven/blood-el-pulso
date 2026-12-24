# blood-el-pulso

Demo didáctico de Blood: una simulación de un torrente sanguíneo que genera `site/index.html`.

- `src/` — motor Blood (simulación, render, entry) y tests.
- `web/` — plantilla HTML, CSS y JS que Blood ensambla; la capa visual.
- `site/` — salida generada por `blood run`; no editar a mano.
- `docs/DATA_CONTRACT.md` — contrato de datos entre Blood y la capa visual.

Comandos (desde la raíz del repo):

```sh
blood test
blood run
blood check && blood lint
```

El idioma de la documentación y la página es español; los identificadores del código son ingleses.
