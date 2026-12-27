# Finanzas E&L

App de finanzas del hogar. React compilado con esbuild y Tailwind; los datos viven en Supabase.

- `src/calculo.js`: todos los cálculos del mes. Celular y escritorio leen de acá, así muestran los mismos números.
- `src/movil.jsx`: versión de celular (menos de 900 px de ancho).
- `src/app.jsx`: datos y versión de escritorio.
- `index.html` y `assets/`: lo que se publica. Se generan, no se editan a mano.
- `casa/`: otra app, independiente de esta.

Para cambiar algo: editar `src/`, correr `npm install` y `npm run build`, y subir todo. GitHub Pages publica `main`.

`npm run demo` arma `demo.html` con datos guardados en `datos.demo.json`. Ese archivo no se sube: este repositorio es público.
