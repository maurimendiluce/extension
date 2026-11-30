# ¿Qué miro ahora? · Recomendador de películas con SVD

Actividad de *Científicos por un día* (Exactas UBA). Los chicos puntúan películas y series desde el celular, y el docente proyecta lo que el modelo SVD descubre con los gustos reales de la clase.

Sin servidor propio: **GitHub Pages** (páginas estáticas) + **Supabase** (base de datos y login del docente). El SVD se calcula en el navegador.

## Qué incluye

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Pantalla de los alumnos: entran con código de sala y apodo, puntúan de 1 a 5 o «No la vi». Cuando el docente lo habilita, ven sus recomendaciones, su gemelo de gustos y el mapa de la clase. |
| `docente.html` | Panel del docente: crea salas, ve la matriz en vivo, el mapa 2D, las recomendaciones, la elección de k y descarga el CSV. Tiene un **modo demo** con datos de ejemplo (no necesita Supabase). |
| `js/catalogo.js` | Lista de películas y series. Editala para cambiar el catálogo. |
| `supabase/cx1d_schema.sql` | Tablas, políticas de seguridad (RLS) y funciones. |
| `js/svd.js`, `js/modelo.js` | SVD (Jacobi de un lado), predicción, recomendación, gemelo y error al esconder puntajes. |

## Puesta en marcha

### 1. Supabase (reutilizando tu proyecto)
1. Abrí el proyecto de Supabase que ya usás en tus otras apps → **SQL Editor** → pegá todo `supabase/cx1d_schema.sql` → **Run**. Todo lleva prefijo `cx1d_`, así que no toca tus tablas.
2. En **Project Settings → API** copiá la *Project URL* y la clave *anon public*.
3. Pegalas en `js/config.js`.
4. El docente entra con un usuario existente de **Authentication → Users** (podés crear uno con *Add user*). Cada usuario ve solo sus salas.

### 2. Probar en tu máquina
Abrir `docente.html` directo con doble clic alcanza para el **modo demo**. Para probar con Supabase conviene un servidor local:

- Ubuntu: `python3 -m http.server 8000`
- Windows (PowerShell): `py -m http.server 8000`

y abrir `http://localhost:8000/docente.html`.

### 3. Publicar en GitHub Pages
1. Subí la carpeta a un repo nuevo (por ejemplo `cx1d-recomendador`).
2. **Settings → Pages → Deploy from a branch → `main` / root**.
3. Quedan en `https://TU-USUARIO.github.io/cx1d-recomendador/` (alumnos) y `.../docente.html` (vos).

La clave *anon* es pública por diseño. La protección real son las políticas RLS y las funciones del SQL: los alumnos no pueden leer ninguna tabla.

## Cómo se usa en clase
1. En `docente.html` ingresá → **Nueva sala**. Proyectá el código (o el link, que ya lleva `?sala=CODIGO`).
2. Los chicos entran, eligen un apodo y puntúan. Ves el avance en **Participantes**.
3. Con ~3 personas ya se puede usar **Matriz**, **Mapa** y **Recomendaciones**. Se actualiza solo cada 4 segundos.
4. Cuando quieras revelar: **Mostrar resultados a los chicos**.
5. **Descargar CSV** para el notebook (ver abajo). Al terminar, **Borrar sala** elimina todos los datos.

**Tips**
- *Modelo «Ceros como puntaje»*: reproduce lo que hace el notebook (el 0 cuenta como puntaje bajo). *«Centrado»*: a cada uno se le resta su promedio, y suele predecir mejor. Alternarlos sirve para discutir por qué.
- Pestaña **¿Cuántos k?**: esconde puntajes al azar y mide el error para cada k. Incluye la comparación con «adivinar con el promedio», un buen punto de partida para el debate sobre cuándo el modelo realmente aporta.
- Con ~10 chicos hay pocos datos: es normal que el modelo gane por poco. Es parte de la conversación.

## Usar los datos de la clase en el notebook
El CSV tiene una fila por persona, una columna por película y `0` = no la vio (igual que `M` en `CX1D_2025.ipynb`):

```python
import pandas as pd
tabla = pd.read_csv("cx1d_ABCDE.csv", index_col=0)
M = tabla.values
usuarios = list(tabla.index)
peliculas = list(tabla.columns)
```

## Privacidad (los chicos son menores)
- No se pide email ni nombre real: solo un apodo por sala.
- No hay datos personales en el repo; los puntajes viven en tu Supabase y se borran con **Borrar sala**.
- Los chicos ven los apodos y puntajes de la clase solo cuando vos habilitás los resultados.

## Cambiar el catálogo
Editá `js/catalogo.js` (`id` único sin espacios ni tildes). No cambies ni borres `id` de una sala que ya tenga puntajes. Para una sala nueva, no hay problema.

## Límites conocidos
- Hasta 60 personas por sala (se cambia en `cx1d_unirse`).
- El plan gratuito de Supabase pausa proyectos inactivos: entrá el día anterior a la actividad.
- El SVD se hace sobre la matriz completa del navegador: pensado para decenas de personas, no miles.
