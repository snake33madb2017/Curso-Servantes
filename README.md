# 🇪🇸 CCSE Studio — PWA Offline-First para el Examen de Nacionalidad Española

**CCSE Studio** es una Progressive Web App (PWA) instalable, diseñada para funcionar 100% en local y sin conexión (*offline-first*), con mecánicas educativas de alta retención tipo Duolingo para preparar el examen oficial **CCSE** del Instituto Cervantes.

---

## 📁 Estructura del proyecto

```text
ccse-studio/
├── data/
│   ├── raw/
│   │   ├── README.md                     # Guía de formatos aceptados para tus 300 preguntas
│   │   └── preguntas_ccse_raw.example.txt# Ejemplo listo para usar o sustituir
│   ├── preguntas_ccse.json               # Generado por npm run build-questions / seed
│   ├── preguntas_ccse.csv                # Generado por npm run build-questions / seed (compatible Excel)
│   ├── ccse.db                           # Base de datos SQLite local persistente
│   └── vapid.json                        # Claves VAPID generadas automáticamente (no versionar)
├── public/
│   ├── css/styles.css                    # Diseño mobile-first, cálido, accesible y responsive
│   ├── icons/                            # Iconos PWA (192px, 512px y SVG)
│   ├── images/ccse/                      # Tus ilustraciones, mapas y diagramas originales (IA / SVG)
│   │   ├── README.md
│   │   ├── t1-poderes-estado.svg
│   │   ├── t2-derechos-constitucion.svg
│   │   ├── t3-organizacion-territorial.svg
│   │   ├── t4-linea-tiempo-cultura.svg
│   │   └── t5-servicios-sociedad.svg
│   ├── js/
│   │   ├── offline-db.js                 # Capa IndexedDB + cola de sincronización offline
│   │   ├── charts.js                     # Gráficos SVG nativos sin dependencias externas
│   │   └── app.js                        # Lógica PWA, Ruta, Simulacro, Perfiles y Push
│   ├── index.html
│   ├── manifest.json                     # Manifiesto PWA instalable con accesos directos
│   └── service-worker.js                 # Caché offline (App Shell + imágenes CCSE + Push)
├── scripts/
│   ├── csv-utils.js                      # Utilidades RFC-4180 CSV, validación y autodetección de imágenes
│   ├── build-questions.js                # Convierte data/raw/*.txt|.md -> JSON y CSV
│   ├── import-db.js                      # Valida e importa JSON/CSV -> data/ccse.db sin duplicados
│   └── seed.js                           # Carga 25 preguntas reales de muestra (5 por tarea) + perfiles
├── server/
│   ├── constants.js                      # Las 5 tareas oficiales, metas diarias y reglas XP/Simulacro
│   ├── db.js                             # Esquema SQLite (better-sqlite3) y helpers de rachas
│   ├── push.js                           # Generación automática VAPID + programador node-cron (17:30)
│   ├── routes.js                         # API REST completa (preguntas, perfiles, stats, sync, push)
│   └── index.js                          # Servidor Express local
└── package.json
```

---

## 🚀 Puesta en marcha rápida (en menos de 1 minuto)

1. **Instalar dependencias:**
   ```bash
   npm install
   ```

2. **Cargar las 25 preguntas de muestra (5 por cada tarea oficial) y perfiles iniciales:**
   ```bash
   npm run seed
   ```

3. **Arrancar el servidor local:**
   ```bash
   npm start
   ```

4. Abre **http://localhost:3000** en Chrome, Edge o tu móvil (en la misma red local) y podrás instalar la PWA desde el icono de la barra de direcciones.

---

## 📚 Cómo cargar tus 300 preguntas oficiales (Pipeline JSON/CSV → SQLite)

1. Coloca tu archivo de texto o markdown con las 300 preguntas completas en:
   - `data/raw/preguntas_ccse_raw.txt` *(o `data/raw/preguntas_ccse_raw.md`)*
   - Consulta `data/raw/README.md` para ver todos los formatos soportados (marcas `*` / `[x]`, `Respuesta: a`, o bloque final `CLAVE DE RESPUESTAS`).

2. Genera automáticamente `data/preguntas_ccse.json` y `data/preguntas_ccse.csv`:
   ```bash
   npm run build-questions
   ```

3. Valida e importa las 300 preguntas a la base de datos local `data/ccse.db` (sin duplicados):
   ```bash
   npm run import-db
   ```
   *(Consejo: si quieres sustituir las 25 preguntas de muestra por tus 300 preguntas oficiales limpiando IDs antiguos, usa `node scripts/import-db.js --replace`; también puedes importar directamente desde el CSV con `node scripts/import-db.js --csv`.)*

---

## 🖼️ Añadir ilustraciones, mapas y diagramas originales (IA / SVG)

1. Guarda tus archivos originales (`.webp`, `.png`, `.jpg`, `.svg`) en `public/images/ccse/`.
2. Vincúlalos a una pregunta de cualquiera de estas dos formas:
   - Escribiendo `Imagen: images/ccse/p042.webp` en el bloque de la pregunta en `data/raw/preguntas_ccse_raw.txt`.
   - O nombrando el archivo con el ID de la pregunta (`p042.png`, `p1042.webp`, `42.svg`), y el script `npm run build-questions` lo asociará automáticamente.
3. Ejecuta `npm run build-questions && npm run import-db`. El Service Worker detecta automáticamente las nuevas imágenes a través de `/api/assets/images` y las cachea para que funcionen **100% offline**.

---

## 🔔 Notificaciones push diarias (17:00 – 18:00)

- Al arrancar `npm start`, el servidor genera automáticamente las claves VAPID en `data/vapid.json` (si no existen) y activa `node-cron`.
- En la pestaña **Ajustes** de la app:
  1. Elige tu hora preferida entre **17:00 y 18:00** (por defecto **17:30**) o cualquier otra hora personalizada.
  2. Pulsa **Activar notificaciones push** y concede el permiso del navegador.
  3. Pulsa **Enviar notificación de prueba** para verificarlo al instante.
- **Anti-spam inteligente:** Antes de enviar el aviso diario, el backend consulta SQLite y **omite el recordatorio si ya cumpliste tu meta de hoy**.

---

## ⌨️ Atajos de teclado en sesiones y simulacros

- `1`, `2`, `3` (o `A`, `B`, `C`): Seleccionar opción
- `Enter` o `→`: Continuar / siguiente pregunta
- `←`: Pregunta anterior (en Simulacro)
- `Esc`: Cerrar imagen ampliada o ventana modal
