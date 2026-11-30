# Entrada de preguntas oficiales del CCSE (`data/raw/`)

Coloca aquí tu archivo con las **300 preguntas oficiales del examen CCSE** (por ejemplo, extraídas del manual del Instituto Cervantes) con alguno de estos nombres:

- `data/raw/preguntas_ccse_raw.txt`
- `data/raw/preguntas_ccse_raw.md`

Luego ejecuta en la terminal:

```bash
npm run build-questions
npm run import-db
```

Esto generará automáticamente:
- `data/preguntas_ccse.json`
- `data/preguntas_ccse.csv`
- Y cargará o actualizará todas las preguntas validadas en `data/ccse.db` sin duplicados.

---

## Formatos admitidos por `npm run build-questions`

El parser es flexible y entiende los formatos más habituales al copiar o exportar preguntas del manual oficial:

### Formato A: Bloques estilo manual oficial del Instituto Cervantes
```txt
TAREA 1: Gobierno, legislación y participación ciudadana

1001. La forma política del Estado español es la...
a) monarquía parlamentaria. *
b) república federal.
c) monarquía absoluta.
Explicación: El artículo 1.3 de la Constitución Española establece la monarquía parlamentaria.
Imagen: images/ccse/t1-poderes-estado.svg
```
*(Si usas códigos de 4 dígitos como `1001`, `2015`, `3004`, `4012`, `5020`, el script detecta automáticamente el número de tarea del primer dígito, incluso sin encabezados `TAREA X`).*

### Formato B: Con etiqueta `Respuesta:` explícita
```txt
[Tarea 3]
15. ¿Cuántas Comunidades Autónomas tiene España?
A) 15
B) 17
C) 19
Respuesta: B
Explicación: España se organiza en 17 Comunidades Autónomas y 2 Ciudades Autónomas (Ceuta y Melilla).
```

### Formato C: Con tabla de claves al final del documento
Puedes pegar las 300 preguntas sin marcar las respuestas inline y añadir al final del archivo una sección `CLAVE DE RESPUESTAS` o `RESPUESTAS`:
```txt
RESPUESTAS
1001: a
1002: b
1003: c
```
o en columnas separadas por espacios/tabulaciones (`1001 a   1002 b   1003 c`).

### Formato D: Marcadores de respuesta correcta inline
El script reconoce cualquiera de estas marcas al principio o final de la opción correcta:
- `*` al final o principio (`*a) ...` o `a) ... *`)
- `[x]` o `[X]` (`a) [x] ...`)
- `(correcta)` o `[correcta]`

### Asociación automática de imágenes
Si añades una imagen original en `public/images/ccse/` con el nombre del ID de la pregunta —por ejemplo `p042.png`, `p042.webp`, `p1001.svg` o `42.jpg`— y no especificaste `Imagen:` en el archivo raw, el script la detecta y la vincula automáticamente.
