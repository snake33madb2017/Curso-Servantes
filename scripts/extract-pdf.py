#!/usr/bin/env python3
"""
CCSE Studio — Extractor oficial del Manual de preparación de la prueba CCSE (PDF)

Lee el manual PDF del Instituto Cervantes (por defecto busca `manual-preparacion-prueba-ccse*.pdf`
en la raíz del repositorio o en `data/raw/`), extrae las 300 preguntas oficiales ordenadas por
columnas (Tareas 1 a 5) junto con el solucionario oficial, vincula recursos visuales educativos
originales de `public/images/ccse/` y genera `data/raw/preguntas_ccse_raw.txt`.

Uso:
  python scripts/extract-pdf.py
  python scripts/extract-pdf.py --pdf "manual-preparacion-prueba-ccse-2026.pdf"
"""

import argparse
import glob
import os
import re
import sys
import pymupdf

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RAW_DIR = os.path.join(ROOT_DIR, 'data', 'raw')
DEFAULT_OUT = os.path.join(RAW_DIR, 'preguntas_ccse_raw.txt')

TAREA_TITLES = {
    1: 'Gobierno, legislación y participación ciudadana',
    2: 'Derechos y deberes fundamentales',
    3: 'Organización territorial de España. Geografía física y política',
    4: 'Cultura e historia de España',
    5: 'Sociedad española',
}

# Mapeo ordenado por prioridad temática para asociar nuestros 13 recursos visuales 100% originales
# (5 diagramas SVG propios + 8 ilustraciones editoriales generadas con IA en public/images/ccse/,
# sin copiar ninguna imagen del PDF oficial).
ORIGINAL_VISUAL_RULES = {
    1: [
        (
            'images/ccse/t1-poderes-estado.svg',
            ['monarquía parlamentaria', 'cortes generales', 'poder legislativo', 'poder ejecutivo',
             'poder judicial', 'jefe del estado', 'tribunal constitucional', 'tribunal supremo'],
        ),
        (
            'images/ccse/ai-t1-congreso-instituciones.jpg',
            ['congreso', 'senado', 'constitución', 'gobierno', 'moncloa', 'zarzuela', 'rey',
             'elecciones', 'voto', 'votar', 'partido político', 'ley', 'diputados', 'ministros', 'presupuestos'],
        ),
        (
            'images/ccse/ai-t1-europa-civica.jpg',
            ['unión europea', 'europea', 'onu', 'otan', 'internacional', 'bandera', 'lengua',
             'cooficial', 'ayuntamiento', 'alcalde', 'policía', 'guardia civil', 'fuerzas armadas',
             'defensor del pueblo', 'instituto', 'academia', 'sede electrónica'],
        ),
    ],
    2: [
        (
            'images/ccse/t2-derechos-constitucion.svg',
            ['mayoría de edad', 'detención', 'defensor del pueblo', 'impuestos', 'tributario',
             'tortura', 'pena de muerte', 'jueces'],
        ),
        (
            'images/ccse/ai-t2-derechos-igualdad.jpg',
            ['igualdad', 'discriminación', 'libertad', 'huelga', 'religión', 'vivienda', 'salud',
             'medio ambiente', 'enseñanza', 'educación', 'seguridad social', 'nacionalidad',
             'ciudadanos', 'derecho', 'constitución'],
        ),
    ],
    3: [
        (
            'images/ccse/ai-t3-geografia-paisajes.jpg',
            ['río', 'monte', 'pico', 'teide', 'mulhacén', 'cordillera', 'pirineos', 'meseta',
             'parque nacional', 'mar ', 'océano', 'clima', 'llanura', 'baleares', 'canarias', 'islas', 'montaña'],
        ),
        (
            'images/ccse/t3-organizacion-territorial.svg',
            ['comunidad autónoma', 'comunidades autónomas', 'ciudad autónoma', 'ciudades autónomas',
             'provincia', 'capital', 'ceuta', 'melilla', 'dónde está', 'dónde están', 'península'],
        ),
    ],
    4: [
        (
            'images/ccse/ai-t4-fiestas-gastronomia.jpg',
            ['paella', 'tortilla', 'jamón', 'gazpacho', 'uvas', 'san juan', 'fallas', 'feria',
             'san fermín', 'semana santa', 'navidad', 'reyes', 'fiesta', 'turrón', 'tapa',
             'vino', 'aceite', 'gastronomía', 'plato', 'bebida', 'hogueras', 'carnaval'],
        ),
        (
            'images/ccse/t4-linea-tiempo-cultura.svg',
            ['quijote', 'cervantes', '1812', '1978', '1986', 'generación del 27', 'garcía lorca',
             'siglo de oro', 'fiesta nacional', 'constitución', 'historia', 'transición'],
        ),
        (
            'images/ccse/ai-t4-patrimonio-cultura.jpg',
            ['alhambra', 'sagrada familia', 'gaudí', 'prado', 'velázquez', 'goya', 'picasso', 'dalí',
             'cine', 'directora', 'actor', 'flamenco', 'guitarra', 'música', 'compositor', 'teatro',
             'museo', 'patrimonio', 'catedral', 'novela', 'escritor', 'premio', 'tenis', 'deporte', 'científica'],
        ),
    ],
    5: [
        (
            'images/ccse/t5-servicios-sociedad.svg',
            ['112', '016', 'emergencias', 'empadronamiento', 'padrón', 'tarjeta sanitaria',
             'educación obligatoria', '6 a 16', 'dni'],
        ),
        (
            'images/ccse/ai-t5-tramites-movilidad.jpg',
            ['tie', 'extranjero', 'conducir', 'carné', 'coche', 'dgt', 'ave', 'tren', 'metro',
             'transporte', 'aeropuerto', 'pasaporte', 'registro civil', 'libro de familia',
             'certificado', 'ayuntamiento', 'trámite', 'permiso'],
        ),
        (
            'images/ccse/ai-t5-sanidad-educacion.jpg',
            ['médico', 'hospital', 'centro de salud', 'farmacia', 'sanidad', 'escuela', 'escolar',
             'universidad', 'eso', 'bachillerato', 'idiomas', 'trabajo', 'trabajadores', 'convenio',
             'seguridad social', 'cotización', 'jubilación', 'reciclaje', 'consumidor', 'vivienda',
             'horario', 'turismo', 'familia', 'niños'],
        ),
    ],
}


def find_default_pdf():
    patterns = [
        os.path.join(ROOT_DIR, '*ccse*.pdf'),
        os.path.join(RAW_DIR, '*ccse*.pdf'),
        os.path.join(ROOT_DIR, '*.pdf'),
        os.path.join(RAW_DIR, '*.pdf'),
    ]
    for pat in patterns:
        matches = sorted(glob.glob(pat))
        if matches:
            return matches[0]
    return None


def clean_spaces(text: str) -> str:
    # Une guiones de salto de línea si los hubiera y normaliza espacios/tabuladores
    text = text.replace('\u00a0', ' ').replace('\t', ' ')
    text = re.sub(r'-\s*\n\s*', '', text)
    text = re.sub(r'\s+', ' ', text)
    return text.strip()


def extract_answer_key(doc) -> dict:
    """Extrae el mapa {id: 'a'|'b'|'c'} de las páginas del Solucionario."""
    answers = {}
    for page_idx in range(len(doc) - 1, max(-1, len(doc) - 8), -1):
        page = doc[page_idx]
        full_text = page.get_text('text')
        if not any(k in full_text.upper() for k in ['SOLUCIONES', 'SOLUCIONARIO', 'TAREA 5', '5001', '1001']):
            continue

        # Ignora encabezado (y < 65) y pie (y > 785)
        lines = []
        for b in page.get_text('blocks'):
            x0, y0, x1, y1, txt, *_ = b
            if y1 < 65 or y0 > 785:
                continue
            for line in txt.splitlines():
                s = line.strip()
                if s:
                    lines.append(s)

        # En el solucionario vienen pares (ID, letra) en líneas consecutivas o misma línea
        i = 0
        while i < len(lines):
            same_line = re.match(r'^([1-5]\d{3})\s+([abcABC])$', lines[i])
            if same_line:
                qid = int(same_line.group(1))
                answers[qid] = same_line.group(2).lower()
                i += 1
                continue

            if re.match(r'^[1-5]\d{3}$', lines[i]) and i + 1 < len(lines) and re.match(r'^[abcABC]$', lines[i + 1]):
                qid = int(lines[i])
                answers[qid] = lines[i + 1].lower()
                i += 2
                continue
            i += 1

    return answers


def is_question_page(page) -> bool:
    """Detecta si una página contiene preguntas reales (con opciones a. y b.) y no el solucionario."""
    txt = page.get_text('text')
    if 'SOLUCIONES' in txt.upper() or 'SOLUCIONARIO' in txt.upper():
        return False

    opt_a = len(re.findall(r'(?m)^\s*a\.\s+', txt))
    opt_b = len(re.findall(r'(?m)^\s*b\.\s+', txt))
    if opt_a < 2 or opt_b < 2:
        return False

    count = 0
    for b in page.get_text('blocks'):
        x0, y0, x1, y1, btxt, *_ = b
        if y1 < 65 or y0 > 785 or x0 < 25:
            continue
        if re.search(r'(?m)^\s*[1-5]\d{3}\s+', btxt):
            count += 1
    return count >= 2


def extract_column_lines(page):
    """Lee el cuerpo de la página en orden natural: columna izquierda (arriba->abajo) y luego derecha."""
    mid_x = page.rect.width / 2.0
    left_blocks = []
    right_blocks = []

    for b in page.get_text('blocks'):
        x0, y0, x1, y1, txt, *_ = b
        # Descartar encabezado, pie de página y banda vertical lateral "PREGUNTAS"
        if y1 < 65 or y0 > 785 or x0 < 25:
            continue
        cleaned = txt.strip()
        if not cleaned or cleaned.upper() == 'PREGUNTAS':
            continue
        if x0 < mid_x - 5:
            left_blocks.append((y0, x0, txt))
        else:
            right_blocks.append((y0, x0, txt))

    left_blocks.sort(key=lambda item: (item[0], item[1]))
    right_blocks.sort(key=lambda item: (item[0], item[1]))

    lines = []
    for _, _, txt in left_blocks + right_blocks:
        for raw_line in txt.splitlines():
            s = raw_line.replace('\u00a0', ' ').strip()
            if s:
                lines.append(s)
    return lines


def parse_questions_from_lines(all_lines):
    """Convierte las líneas ordenadas en un diccionario {id: {id, tarea, pregunta, opciones}}."""
    questions = {}
    current = None
    active_opt = None  # None = todavía en el enunciado; 0='a', 1='b', 2='c'

    def flush():
        nonlocal current, active_opt
        if current is None:
            return
        current['pregunta'] = clean_spaces(current['pregunta'])
        current['opciones'] = [clean_spaces(o) for o in current['opciones'] if clean_spaces(o)]
        questions[current['id']] = current
        current = None
        active_opt = None

    for line in all_lines:
        # Nuevo inicio de pregunta: ej. "1001" solo en la línea o "1001   España es..."
        m_q_only = re.match(r'^([1-5]\d{3})$', line)
        m_q_inline = re.match(r'^([1-5]\d{3})\s+(.+)$', line)

        if m_q_only or m_q_inline:
            qid = int((m_q_only or m_q_inline).group(1))
            # Evitar confundir un año aislado dentro de una frase con un ID
            valid_ranges = (
                (1001 <= qid <= 1120)
                or (2001 <= qid <= 2036)
                or (3001 <= qid <= 3024)
                or (4001 <= qid <= 4036)
                or (5001 <= qid <= 5084)
            )
            if valid_ranges and qid not in questions:
                flush()
                rest = m_q_inline.group(2).strip() if m_q_inline else ''
                current = {
                    'id': qid,
                    'tarea': qid // 1000,
                    'pregunta': rest,
                    'opciones': ['', '', ''],
                }
                active_opt = None
                continue

        if current is None:
            continue

        # Opción a. / b. / c.
        m_opt = re.match(r'^([abc])\.\s*(.*)$', line)
        if m_opt:
            idx = {'a': 0, 'b': 1, 'c': 2}[m_opt.group(1)]
            active_opt = idx
            current['opciones'][idx] = m_opt.group(2).strip()
            continue

        # Continuación de enunciado o de la opción actual
        if active_opt is None:
            current['pregunta'] = (current['pregunta'] + ' ' + line).strip()
        else:
            current['opciones'][active_opt] = (current['opciones'][active_opt] + ' ' + line).strip()

    flush()
    return questions


def pick_original_visual(tarea: int, pregunta: str, opciones: list) -> str | None:
    rules = ORIGINAL_VISUAL_RULES.get(tarea, [])
    haystack = (pregunta + ' ' + ' '.join(opciones)).lower()
    for img_path, keywords in rules:
        for kw in keywords:
            if kw in haystack:
                return img_path
    return None


def main():
    parser = argparse.ArgumentParser(description='Extrae las 300 preguntas oficiales del PDF del manual CCSE.')
    parser.add_argument('--pdf', default=None, help='Ruta al PDF oficial del Instituto Cervantes')
    parser.add_argument('--out', default=DEFAULT_OUT, help='Ruta de salida para preguntas_ccse_raw.txt')
    args = parser.parse_args()

    pdf_path = args.pdf or find_default_pdf()
    if not pdf_path or not os.path.exists(pdf_path):
        print('❌ No se encontró ningún archivo PDF del manual CCSE en el repositorio.', file=sys.stderr)
        sys.exit(1)

    print(f'📘 Abriendo PDF oficial: {os.path.relpath(pdf_path, ROOT_DIR)}')
    doc = pymupdf.open(pdf_path)

    answers = extract_answer_key(doc)
    print(f'🔑 Respuestas extraídas del solucionario: {len(answers)}')

    all_lines = []
    q_pages = []
    for idx, page in enumerate(doc):
        if is_question_page(page):
            q_pages.append(idx + 1)
            all_lines.extend(extract_column_lines(page))

    print(f'📄 Páginas de preguntas detectadas ({len(q_pages)}): {q_pages}')
    questions = parse_questions_from_lines(all_lines)
    print(f'📚 Preguntas extraídas: {len(questions)}')

    # Validación exhaustiva
    expected_ids = (
        list(range(1001, 1121))
        + list(range(2001, 2037))
        + list(range(3001, 3025))
        + list(range(4001, 4037))
        + list(range(5001, 5085))
    )
    missing_q = [qid for qid in expected_ids if qid not in questions]
    missing_a = [qid for qid in expected_ids if qid not in answers]

    if missing_q:
        print(f'⚠️  Faltan {len(missing_q)} preguntas: {missing_q[:20]}', file=sys.stderr)
    if missing_a:
        print(f'⚠️  Faltan {len(missing_a)} respuestas en el solucionario: {missing_a[:20]}', file=sys.stderr)

    bad_opts = []
    for qid in expected_ids:
        q = questions.get(qid)
        if not q:
            continue
        expected_opt_count = 2 if q['tarea'] == 2 else 3
        if len(q['opciones']) != expected_opt_count or not q['pregunta']:
            bad_opts.append((qid, len(q['opciones']), q['pregunta'][:40]))

    if bad_opts:
        print(f'⚠️  Preguntas con formato de opciones inusual ({len(bad_opts)}): {bad_opts[:10]}', file=sys.stderr)

    if missing_q or missing_a or bad_opts:
        sys.exit(2)

    # Escribir data/raw/preguntas_ccse_raw.txt limpio y normalizado
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    letters = ['a', 'b', 'c']
    visuals_linked = 0

    with open(args.out, 'w', encoding='utf-8') as f:
        f.write('# Banco oficial de 300 preguntas CCSE 2026 (extraído del Manual del Instituto Cervantes)\n')
        f.write('# Generado automáticamente por scripts/extract-pdf.py\n\n')

        last_tarea = None
        for qid in expected_ids:
            q = questions[qid]
            ans_letter = answers[qid]
            ans_idx = {'a': 0, 'b': 1, 'c': 2}[ans_letter]

            if q['tarea'] != last_tarea:
                last_tarea = q['tarea']
                f.write(f"TAREA {last_tarea}: {TAREA_TITLES[last_tarea]}\n\n")

            f.write(f"{qid}. {q['pregunta']}\n")
            for idx, opt in enumerate(q['opciones']):
                mark = ' *' if idx == ans_idx else ''
                f.write(f"{letters[idx]}) {opt}{mark}\n")

            img = pick_original_visual(q['tarea'], q['pregunta'], q['opciones'])
            if img:
                f.write(f"Imagen: {img}\n")
                visuals_linked += 1
            f.write('\n')

    print(f'\n✅ ¡Extracción 100% completa! {len(expected_ids)}/300 preguntas guardadas en:')
    print(f'   → {os.path.relpath(args.out, ROOT_DIR)}')
    print(f'   → Recursos visuales originales vinculados: {visuals_linked} preguntas\n')


if __name__ == '__main__':
    main()
