# Recursos visuales originales (`public/images/ccse/`)

Esta carpeta almacena **ilustraciones, mapas esquemáticos, líneas de tiempo y diagramas originales** creados específicamente para **CCSE Studio** (por ejemplo, SVG vectoriales propios o gráficos generados con IA).

> **Buenas prácticas de propiedad intelectual:** Evita copiar capturas o gráficos directamente del manual PDF oficial para mantener una base limpia y apta para distribución o evolución comercial.

## Formatos soportados
- `.svg` (recomendado para esquemas y mapas ligeros)
- `.webp` (recomendado para ilustraciones generadas con IA)
- `.png`
- `.jpg` / `.jpeg`

## Cómo vincular una imagen a una pregunta
1. **Manualmente en tu archivo raw** (`data/raw/preguntas_ccse_raw.txt`):
   ```txt
   Imagen: images/ccse/p042.webp
   ```
2. **Automáticamente por ID de pregunta:**
   Guarda el archivo como `p042.png`, `p42.webp` o `1042.png` (coincidiendo con el `id` de la pregunta) y ejecuta `npm run build-questions && npm run import-db`.

## Caché 100% offline
El Service Worker consulta automáticamente `/api/assets/images` y cachea todos los archivos de esta carpeta con estrategia *Cache-First* para que puedan verse y ampliarse incluso en modo avión.
