# -*- coding: utf-8 -*-
"""
CCSE Studio — Generador de Presentación Corporativa B2B (8 diapositivas Full HD 1920x1080)
Estética: Editorial Europeo Sobrio (#F7F7F5, #FFFFFF, #152238, #111827, #E4E4DF)
"""
import os
import shutil
import textwrap
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(BASE_DIR, 'presentacion-b2b')
IMG_DIR = os.path.join(BASE_DIR, 'public', 'images', 'ccse')
FONT_DIR = r'C:\Windows\Fonts'

W, H = 1920, 1080

# Paleta Editorial Europeo Sobrio
BG = (247, 247, 245)          # #F7F7F5
BG_SUB = (240, 240, 236)      # #F0F0EC
SURFACE = (255, 255, 255)     # #FFFFFF
BORDER = (224, 224, 218)      # #E0E0DA
BORDER_STRONG = (200, 200, 192)
INK = (17, 24, 39)            # #111827
INK_SOFT = (55, 65, 81)       # #374151
MUTED = (107, 114, 128)       # #6B7280
PRIMARY = (21, 34, 56)        # #152238 (Oxford Ink)
PRIMARY_SOFT = (238, 241, 246)
SUCCESS = (29, 94, 70)        # #1D5E46
SUCCESS_SOFT = (237, 245, 241)
GARNET = (140, 45, 56)        # #8C2D38
GOLD = (143, 106, 40)         # #8F6A28
WHITE = (255, 255, 255)

def font(name, size):
    candidates = {
        'bold': ['segoeuib.ttf', 'arialbd.ttf'],
        'regular': ['segoeui.ttf', 'arial.ttf'],
        'light': ['segoeuisl.ttf', 'segoeui.ttf'],
        'serif': ['georgiab.ttf', 'georgia.ttf']
    }
    for fname in candidates.get(name, ['segoeui.ttf']):
        p = os.path.join(FONT_DIR, fname)
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def wrap_draw(draw, text, x, y, max_w, fnt, fill, line_spacing=1.35):
    words = text.split(' ')
    lines = []
    cur = ''
    for w in words:
        test = (cur + ' ' + w).strip()
        bbox = draw.textbbox((0, 0), test, font=fnt)
        if bbox[2] - bbox[0] <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)

    cur_y = y
    sample_h = draw.textbbox((0, 0), 'Ág', font=fnt)[3]
    step = int(sample_h * line_spacing)
    for line in lines:
        draw.text((x, cur_y), line, font=fnt, fill=fill)
        cur_y += step
    return cur_y

def rounded_card(draw, box, fill=SURFACE, outline=BORDER, radius=14, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

def draw_brand_mark(draw, x, y, size=44):
    draw.rounded_rectangle([x, y, x + size, y + size], radius=10, fill=PRIMARY)
    # Minimalist architectural columns icon inside brand mark
    m = int(size * 0.22)
    draw.line([(x + m, y + size - m), (x + size - m, y + size - m)], fill=WHITE, width=2)
    draw.polygon([
        (x + size // 2, y + m),
        (x + m, y + int(size * 0.44)),
        (x + size - m, y + int(size * 0.44))
    ], outline=WHITE, width=2)
    for cx in [0.33, 0.5, 0.67]:
        px = x + int(size * cx)
        draw.line([(px, y + int(size * 0.48)), (px, y + size - m - 2)], fill=WHITE, width=2)

def base_slide(slide_num, total_slides=8, kicker=''):
    img = Image.new('RGB', (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Subtle top bar hairline
    draw.rectangle([0, 0, W, 6], fill=PRIMARY)

    # Header brand & slide number
    draw_brand_mark(draw, 96, 54, 42)
    draw.text((152, 60), 'CCSE Studio', font=font('bold', 25), fill=INK)
    draw.text((314, 64), '·  Programa Despachos de Extranjería', font=font('regular', 21), fill=MUTED)

    if kicker:
        kb = draw.textbbox((0, 0), kicker.upper(), font=font('bold', 16))
        kw = kb[2] - kb[0] + 28
        kx = W - 96 - kw
        draw.rounded_rectangle([kx, 58, W - 96, 92], radius=6, fill=SURFACE, outline=BORDER, width=1)
        draw.text((kx + 14, 65), kicker.upper(), font=font('bold', 16), fill=PRIMARY)

    # Bottom editorial hairline & footer
    draw.line([(96, H - 72), (W - 96, H - 72)], fill=BORDER, width=2)
    draw.text((96, H - 54), 'Herramienta educativa independiente · Temario CCSE 2026 · No afiliada al Instituto Cervantes', font=font('regular', 17), fill=MUTED)
    page_txt = f'{slide_num:02d} / {total_slides:02d}'
    pb = draw.textbbox((0, 0), page_txt, font=font('bold', 18))
    draw.text((W - 96 - (pb[2] - pb[0]), H - 55), page_txt, font=font('bold', 18), fill=INK_SOFT)

    return img, draw

def make_slide_1():
    img = Image.new('RGB', (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Architectural left column accent
    draw.rectangle([0, 0, 14, H], fill=PRIMARY)

    # Top brand row
    draw_brand_mark(draw, 120, 86, 52)
    draw.text((188, 94), 'CCSE Studio', font=font('bold', 30), fill=INK)

    # Eyebrow tag
    draw.rounded_rectangle([120, 210, 620, 254], radius=7, fill=SURFACE, outline=BORDER_STRONG, width=2)
    draw.text((140, 220), 'PROPUESTA COMERCIAL B2B · DESPACHOS Y GESTORÍAS', font=font('bold', 17), fill=PRIMARY)

    # Main editorial headline
    y = wrap_draw(
        draw,
        'Evita expedientes parados por el CCSE y eleva la marca de tu despacho.',
        120, 290, 1120, font('bold', 66), INK, line_spacing=1.18
    )

    # Subtitle
    wrap_draw(
        draw,
        'Entrega a cada cliente de Nacionalidad Española una plataforma web privada (300 preguntas 2026 comentadas, Modo Audio y simulacros) con el respaldo visual de tu firma.',
        120, y + 28, 1020, font('regular', 28), INK_SOFT, line_spacing=1.42
    )

    # Right side editorial metrics panel
    rx = 1320
    rounded_card(draw, [rx, 180, W - 100, H - 150], fill=SURFACE, outline=BORDER_STRONG, radius=16, width=2)
    draw.text((rx + 42, 224), 'RESUMEN EJECUTIVO', font=font('bold', 17), fill=MUTED)
    draw.line([(rx + 42, 260), (W - 142, 260)], fill=BORDER, width=2)

    stats = [
        ('Desde 4,99 €', 'Coste por licencia (+ IVA deducible)'),
        ('300 preguntas', 'Temario 2026 con explicación y gráficos'),
        ('100 % Offline', 'Sin descargas · iPhone, Android y PC'),
        ('5 licencias', 'Piloto gratuito sin compromiso'),
    ]
    sy = 296
    for big, sub in stats:
        draw.text((rx + 42, sy), big, font=font('bold', 40), fill=PRIMARY)
        draw.text((rx + 42, sy + 52), sub, font=font('regular', 20), fill=MUTED)
        sy += 136
        if sy < H - 220:
            draw.line([(rx + 42, sy - 26), (W - 142, sy - 26)], fill=BORDER, width=1)

    # Footer
    draw.line([(120, H - 84), (W - 100, H - 84)], fill=BORDER, width=2)
    draw.text((120, H - 62), 'CCSE Studio · Dossier Comercial para Despachos de Extranjería · 2026', font=font('regular', 19), fill=MUTED)
    draw.text((W - 210, H - 62), '01 / 08', font=font('bold', 19), fill=INK_SOFT)
    img.save(os.path.join(OUT_DIR, 'slide-01.png'), optimize=True)

def make_slide_2():
    img, draw = base_slide(2, kicker='El reto diario')
    draw.text((96, 145), 'EL PROBLEMA EN LOS DESPACHOS DE EXTRANJERÍA', font=font('bold', 18), fill=MUTED)
    wrap_draw(draw, 'Por qué el examen CCSE frena tus expedientes y tus márgenes', 96, 180, 1400, font('bold', 48), INK, 1.18)

    cards = [
        ('01', 'Competencia solo por precio',
         'Cuando un cliente compara presupuestos de 500 € a 800 € entre varios despachos que ofrecen aparentemente lo mismo, acaba eligiendo el más barato.'),
        ('02', 'Expedientes bloqueados meses',
         'El cliente pospone el estudio o usa apps llenas de anuncios, suspende el CCSE y su expediente de nacionalidad se queda paralizado durante meses.'),
        ('03', 'Horas perdidas por WhatsApp',
         'Tu equipo administrativo acaba respondiendo dudas básicas sobre dónde estudiar, fechas o mecánicas de examen en lugar de tramitar nuevos casos.'),
    ]

    cw = 544
    gap = 48
    start_x = 96
    top_y = 330
    bot_y = 830

    for i, (num, title, desc) in enumerate(cards):
        x0 = start_x + i * (cw + gap)
        rounded_card(draw, [x0, top_y, x0 + cw, bot_y], fill=SURFACE, outline=BORDER, radius=14, width=2)
        draw.rounded_rectangle([x0 + 36, top_y + 38, x0 + 104, top_y + 92], radius=8, fill=BG, outline=BORDER, width=2)
        draw.text((x0 + 54, top_y + 49), num, font=font('bold', 26), fill=PRIMARY)
        y = wrap_draw(draw, title, x0 + 36, top_y + 128, cw - 72, font('bold', 30), INK, 1.24)
        draw.line([(x0 + 36, y + 18), (x0 + cw - 36, y + 18)], fill=BORDER, width=1)
        wrap_draw(draw, desc, x0 + 36, y + 40, cw - 72, font('regular', 23), INK_SOFT, 1.44)

    # Bottom takeaway strip
    rounded_card(draw, [96, 875, W - 96, 966], fill=PRIMARY, outline=PRIMARY, radius=12, width=1)
    draw.text((134, 904), 'Conclusión:', font=font('bold', 24), fill=(210, 222, 240))
    draw.text((284, 904), 'Resolver la preparación del CCSE a tus clientes cuesta menos del 1,5 % del expediente y diferencia tu firma al instante.', font=font('regular', 24), fill=WHITE)

    img.save(os.path.join(OUT_DIR, 'slide-02.png'), optimize=True)

def make_slide_3():
    img, draw = base_slide(3, kicker='Co-Branding')
    draw.text((96, 145), 'LA SOLUCIÓN EN EL BOLSILLO DE TU CLIENTE', font=font('bold', 18), fill=MUTED)
    wrap_draw(draw, 'Tu firma visible cada día durante toda su preparación', 96, 180, 960, font('bold', 48), INK, 1.18)

    bullets = [
        ('Franja de Co-Branding propia', 'Cada alumno ve «Acceso cortesía de Tu Despacho» al entrar con tu enlace exclusivo.'),
        ('Cero anuncios ni competencia', 'Un entorno privado, sobrio y serio acorde con el prestigio de un despacho jurídico.'),
        ('Instalable sin App Store', 'Funciona en iPhone, Android y ordenador desde un solo enlace de WhatsApp y trabaja offline.'),
        ('Boca a boca natural', 'Cuando el cliente comparte su diploma de simulacro con amigos, tu despacho viaja con él.'),
    ]
    by = 345
    for title, desc in bullets:
        draw.rounded_rectangle([96, by + 6, 114, by + 24], radius=4, fill=PRIMARY)
        draw.text((134, by), title, font=font('bold', 26), fill=INK)
        by = wrap_draw(draw, desc, 134, by + 36, 870, font('regular', 22), INK_SOFT, 1.38) + 28

    # Phone Mockup on the right
    px, py, pw, ph = 1150, 148, 640, 825
    rounded_card(draw, [px, py, px + pw, py + ph], fill=(24, 30, 42), outline=(45, 55, 72), radius=34, width=3)
    # Screen inside
    sx, sy, sw, sh = px + 18, py + 22, pw - 36, ph - 44
    draw.rounded_rectangle([sx, sy, sx + sw, sy + sh], radius=24, fill=BG)

    # App header inside phone
    draw.rounded_rectangle([sx, sy, sx + sw, sy + 64], radius=24, fill=SURFACE)
    draw.rectangle([sx, sy + 40, sx + sw, sy + 64], fill=SURFACE)
    draw_brand_mark(draw, sx + 22, sy + 14, 34)
    draw.text((sx + 68, sy + 18), 'CCSE Studio', font=font('bold', 21), fill=INK)
    draw.rounded_rectangle([sx + sw - 125, sy + 18, sx + sw - 22, sy + 48], radius=6, fill=BG, outline=BORDER, width=1)
    draw.text((sx + sw - 110, sy + 23), '0 XP · APTO', font=font('bold', 15), fill=PRIMARY)
    draw.line([(sx, sy + 64), (sx + sw, sy + 64)], fill=BORDER, width=1)

    # Co-branding ribbon inside phone (HERO HIGHLIGHT)
    draw.rectangle([sx, sy + 65, sx + sw, sy + 122], fill=PRIMARY_SOFT)
    draw.line([(sx, sy + 122), (sx + sw, sy + 122)], fill=BORDER_STRONG, width=2)
    draw.text((sx + 22, sy + 76), 'Acceso cortesía de', font=font('regular', 16), fill=MUTED)
    draw.text((sx + 165, sy + 75), 'Bufete Ejemplo · Extranjería', font=font('bold', 17), fill=PRIMARY)
    draw.rounded_rectangle([sx + sw - 112, sy + 78, sx + sw - 20, sy + 106], radius=5, fill=SURFACE, outline=BORDER_STRONG, width=1)
    draw.text((sx + sw - 98, sy + 83), 'Partner', font=font('bold', 14), fill=SUCCESS)

    # Card inside phone with real editorial illustration
    cx, cy, cw = sx + 22, sy + 142, sw - 44
    rounded_card(draw, [cx, cy, cx + cw, cy + 622], fill=SURFACE, outline=BORDER, radius=14, width=2)
    draw.text((cx + 22, cy + 18), 'RETO RÁPIDO · TAREA 1 · GOBIERNO Y LEYES', font=font('bold', 14), fill=MUTED)

    # Paste real AI illustration cropped cleanly
    ai_path = os.path.join(IMG_DIR, 'ai-t1-congreso-instituciones.jpg')
    if os.path.exists(ai_path):
        art = Image.open(ai_path).convert('RGB')
        art = art.resize((cw - 44, 215), Image.Resampling.LANCZOS)
        img.paste(art, (cx + 22, cy + 48))
        draw.rectangle([cx + 22, cy + 48, cx + cw - 22, cy + 263], outline=BORDER, width=1)

    qy = wrap_draw(draw, '¿Qué forma política establece la Constitución de 1978 para el Estado español?', cx + 22, cy + 282, cw - 44, font('bold', 20), INK, 1.3)

    opts = [
        ('A', 'República parlamentaria', False),
        ('B', 'Monarquía parlamentaria', True),
        ('C', 'Monarquía federal', False),
    ]
    oy = qy + 14
    for k, txt, ok in opts:
        fill_c = SUCCESS_SOFT if ok else SURFACE
        out_c = SUCCESS if ok else BORDER_STRONG
        draw.rounded_rectangle([cx + 22, oy, cx + cw - 22, oy + 52], radius=8, fill=fill_c, outline=out_c, width=2 if ok else 1)
        draw.rounded_rectangle([cx + 34, oy + 11, cx + 64, oy + 41], radius=5, fill=SUCCESS if ok else BG, outline=out_c, width=1)
        draw.text((cx + 43, oy + 15), k, font=font('bold', 16), fill=WHITE if ok else INK_SOFT)
        draw.text((cx + 78, oy + 15), txt, font=font('bold' if ok else 'regular', 18), fill=SUCCESS if ok else INK)
        oy += 62

    draw.rounded_rectangle([cx + 22, oy + 4, cx + cw - 22, oy + 62], radius=8, fill=PRIMARY)
    draw.text((cx + 124, oy + 20), 'Empezar lección de 3 min (10 preg.)', font=font('bold', 18), fill=WHITE)

    img.save(os.path.join(OUT_DIR, 'slide-03.png'), optimize=True)

def make_slide_4():
    img, draw = base_slide(4, kicker='Contenido 2026')
    draw.text((96, 145), 'QUÉ INCLUYE CADA LICENCIA PARA TU CLIENTE', font=font('bold', 18), fill=MUTED)
    wrap_draw(draw, 'Una experiencia completa pensada para aprobar a la primera', 96, 180, 1500, font('bold', 48), INK, 1.18)

    items = [
        ('300 Preguntas 2026', 'Banco 100 % original alineado con las 5 tareas oficiales, cada una con explicación clara para entender el porqué.'),
        ('Simulacros + Predictor APTO', '25 preguntas en 45 minutos con nota proyectada /25, cuenta atrás al examen e informe descargable PNG.'),
        ('Modo Audio Manos Libres', 'Reproducción hablada en español para estudiar en el metro, en coche o caminando sin mirar la pantalla.'),
        ('Mapa Interactivo de España', 'Las 17 CCAA, 2 Ciudades Autónomas, capitales, lenguas cooficiales y modo reto visual.'),
        ('Chuleta Express 2026', 'Tarjetas rápidas con cifras, fechas clave, edades legales y teléfonos esenciales (112 · 016 · 060).'),
        ('100 % Offline y Anti-Spam', 'Funciona sin internet ni datos móviles e incluye 13 recursos visuales y recordatorios diarios discretos.'),
    ]

    cols = 3
    cw = 548
    ch = 280
    gx = 42
    gy = 36
    sx = 96
    sy = 315

    for idx, (title, desc) in enumerate(items):
        r = idx // cols
        c = idx % cols
        x0 = sx + c * (cw + gx)
        y0 = sy + r * (ch + gy)
        rounded_card(draw, [x0, y0, x0 + cw, y0 + ch], fill=SURFACE, outline=BORDER, radius=14, width=2)
        draw.rounded_rectangle([x0 + 30, y0 + 28, x0 + 82, y0 + 68], radius=7, fill=BG, outline=BORDER, width=1)
        draw.text((x0 + 44, y0 + 36), f'0{idx+1}', font=font('bold', 20), fill=PRIMARY)
        draw.text((x0 + 30, y0 + 88), title, font=font('bold', 26), fill=INK)
        wrap_draw(draw, desc, x0 + 30, y0 + 132, cw - 60, font('regular', 21), INK_SOFT, 1.4)

    img.save(os.path.join(OUT_DIR, 'slide-04.png'), optimize=True)

def make_slide_5():
    img, draw = base_slide(5, kicker='Operativa')
    draw.text((96, 145), 'IMPLEMENTACIÓN EN 24 HORAS · CERO CARGA IT', font=font('bold', 18), fill=MUTED)
    wrap_draw(draw, 'Cómo funciona en tu despacho en 3 pasos', 96, 180, 1400, font('bold', 48), INK, 1.18)

    steps = [
        ('PASO 01', 'Activamos tu espacio', 'En menos de 24 horas configuramos tu enlace co-branded (/app?partner=tu-despacho) y tu código exclusivo de licencias.'),
        ('PASO 02', 'Entregas por WhatsApp', 'Cuando un cliente firma su expediente, tu equipo solo le reenvía un mensaje de 3 líneas con el enlace y código. Sin formularios.'),
        ('PASO 03', 'Nosotros damos soporte', 'Cualquier duda técnica, recuperación de contraseña o consulta sobre la app la resuelve nuestra Mesa de Ayuda. Tú sigues en lo legal.'),
    ]

    cw = 528
    gap = 72
    sx = 96
    ty = 335
    by = 770

    for i, (tag, title, desc) in enumerate(steps):
        x0 = sx + i * (cw + gap)
        rounded_card(draw, [x0, ty, x0 + cw, by], fill=SURFACE, outline=BORDER_STRONG if i == 1 else BORDER, radius=14, width=2)
        draw.text((x0 + 34, ty + 34), tag, font=font('bold', 17), fill=PRIMARY)
        draw.line([(x0 + 34, ty + 68), (x0 + 130, ty + 68)], fill=PRIMARY, width=3)
        draw.text((x0 + 34, ty + 94), title, font=font('bold', 30), fill=INK)
        wrap_draw(draw, desc, x0 + 34, ty + 148, cw - 68, font('regular', 23), INK_SOFT, 1.44)

        if i < 2:
            ax = x0 + cw + 14
            ay = (ty + by) // 2
            draw.line([(ax, ay), (ax + 44, ay)], fill=PRIMARY, width=3)
            draw.polygon([(ax + 44, ay), (ax + 32, ay - 9), (ax + 32, ay + 9)], fill=PRIMARY)

    # Bottom reassurance card
    rounded_card(draw, [96, 825, W - 96, 955], fill=SURFACE, outline=BORDER, radius=12, width=2)
    draw.text((134, 854), 'CONTROL TOTAL DESDE NUESTRO PANEL DE PARTNERS', font=font('bold', 17), fill=MUTED)
    draw.text((134, 888), 'Recibes seguimiento transparente de plazas utilizadas, alumnos activados y ampliación inmediata de licencias cuando lo necesites.', font=font('regular', 23), fill=INK)

    img.save(os.path.join(OUT_DIR, 'slide-05.png'), optimize=True)

def make_slide_6():
    img, draw = base_slide(6, kicker='Tarifas y ROI')
    draw.text((96, 145), 'MODELOS DE COLABORACIÓN B2B (+ 21 % IVA DEDUCIBLE)', font=font('bold', 18), fill=MUTED)
    wrap_draw(draw, 'Inversión mínima frente a tus honorarios de nacionalidad', 96, 180, 1500, font('bold', 46), INK, 1.18)

    plans = [
        ('PAGO POR VOLUMEN', 'Packs Prepago', '175 €', 'desde · + IVA (no caducan)', False, [
            '25 licencias: 175 € (7,00 € / alumno)',
            '50 licencias: 299 € (5,98 € / alumno)',
            '100 licencias: 499 € (4,99 € / alumno)',
            'Código exclusivo + co-branding',
            'Soporte técnico incluido',
        ]),
        ('RECOMENDADO · MRR', 'Plan Co-Branded', '99 €', '/ mes + IVA (990 €/año)', True, [
            'Hasta 30 alumnos nuevos al mes',
            'Coste efectivo desde 3,30 €/alumno',
            'Enlace propio y franja co-branded',
            'Informe mensual de activaciones',
            'Sin permanencia · Soporte prioritario',
        ]),
        ('CREADORES Y RRSS', 'Programa Afiliados', '4,00 €', 'comisión por venta · 0 € fijo', False, [
            'Ideal para abogados en TikTok / IG',
            '0 € de inversión inicial',
            'Enlace con atribución automática',
            'Liquidación mensual con factura',
            'Soporte integral a cargo nuestro',
        ]),
    ]

    cw = 548
    gap = 42
    sx = 96
    ty = 290
    by = 855

    for i, (kicker, title, price, sub, featured, feats) in enumerate(plans):
        x0 = sx + i * (cw + gap)
        outline = PRIMARY if featured else BORDER
        rounded_card(draw, [x0, ty, x0 + cw, by], fill=SURFACE, outline=outline, radius=14, width=3 if featured else 2)
        if featured:
            draw.rectangle([x0 + 2, ty + 2, x0 + cw - 2, ty + 10], fill=PRIMARY)

        draw.text((x0 + 32, ty + 30), kicker, font=font('bold', 15), fill=PRIMARY if featured else MUTED)
        draw.text((x0 + 32, ty + 58), title, font=font('bold', 30), fill=INK)
        draw.text((x0 + 32, ty + 110), price, font=font('bold', 52), fill=PRIMARY)
        draw.text((x0 + 32, ty + 178), sub, font=font('regular', 19), fill=MUTED)
        draw.line([(x0 + 32, ty + 220), (x0 + cw - 32, ty + 220)], fill=BORDER, width=1)

        fy = ty + 244
        for f in feats:
            # Crisp vector checkmark (no missing-glyph tofu boxes)
            draw.line([(x0 + 32, fy + 14), (x0 + 38, fy + 20), (x0 + 49, fy + 8)], fill=SUCCESS, width=3)
            wrap_draw(draw, f, x0 + 62, fy, cw - 94, font('regular', 21), INK_SOFT, 1.3)
            fy += 54

    # ROI note
    rounded_card(draw, [96, 888, W - 96, 964], fill=SUCCESS_SOFT, outline=(197, 223, 211), radius=10, width=2)
    draw.text((130, 912), 'Retorno inmediato: cerrar 1 solo expediente adicional de nacionalidad al mes cubre la inversión anual completa del despacho.', font=font('bold', 22), fill=SUCCESS)

    img.save(os.path.join(OUT_DIR, 'slide-06.png'), optimize=True)

def make_slide_7():
    img, draw = base_slide(7, kicker='Garantías')
    draw.text((96, 145), 'SEGURIDAD JURÍDICA, PRIVACIDAD Y TRANSPARENCIA', font=font('bold', 18), fill=MUTED)
    wrap_draw(draw, 'Diseñado para proteger la relación con tus clientes', 96, 180, 1500, font('bold', 48), INK, 1.18)

    blocks = [
        ('Cláusula estricta de No Competencia',
         'CCSE Studio es exclusivamente una plataforma educativa. No tramitamos nacionalidades, no ofrecemos asesoría legal ni cedemos datos de tus clientes a terceros o despachos competidores.'),
        ('Seguridad y Privacidad RGPD',
         'Comunicaciones cifradas HTTPS, contraseñas protegidas con hash criptográfico (scrypt), sesiones HttpOnly firmadas, protección anti-bots y principio de minimización de datos.'),
        ('Independencia Institucional y Contenido 100 % Propio',
         'Todo el banco de 300 preguntas, explicaciones y 13 gráficos son de elaboración original alineados con el temario 2026. Herramienta educativa independiente no afiliada al Instituto Cervantes.'),
    ]

    y = 325
    for title, desc in blocks:
        rounded_card(draw, [96, y, W - 96, y + 185], fill=SURFACE, outline=BORDER, radius=14, width=2)
        draw.rectangle([96, y + 24, 104, y + 161], fill=PRIMARY)
        draw.text((140, y + 28), title, font=font('bold', 28), fill=INK)
        wrap_draw(draw, desc, 140, y + 76, W - 280, font('regular', 23), INK_SOFT, 1.4)
        y += 212

    img.save(os.path.join(OUT_DIR, 'slide-07.png'), optimize=True)

def make_slide_8():
    img = Image.new('RGB', (W, H), PRIMARY)
    draw = ImageDraw.Draw(img)

    # Subtle architectural border frame
    draw.rectangle([48, 48, W - 48, H - 48], outline=(48, 66, 96), width=2)

    draw.text((120, 128), 'PRÓXIMO PASO · SIN RIESGO NI COMPROMISO', font=font('bold', 19), fill=(176, 194, 222))
    y = wrap_draw(
        draw,
        'Activa hoy tu piloto gratuito con 5 licencias completas.',
        120, 178, 1380, font('bold', 64), WHITE, 1.18
    )

    wrap_draw(
        draw,
        'Te entregamos tu enlace co-branded y un código con 5 accesos completos valorados en 74,95 € para que lo pruebes esta misma semana con tus próximos clientes de nacionalidad.',
        120, y + 24, 1220, font('regular', 28), (216, 226, 240), 1.42
    )

    # White CTA card
    rounded_card(draw, [120, 585, W - 120, 860], fill=SURFACE, outline=SURFACE, radius=16, width=1)
    draw.text((166, 628), 'SOLICITA TU PILOTO EN 1 MINUTO', font=font('bold', 18), fill=MUTED)
    draw.text((166, 668), 'ccsestudio.es/partners', font=font('bold', 42), fill=PRIMARY)
    draw.line([(166, 738), (W - 166, 738)], fill=BORDER, width=2)

    draw.text((166, 768), 'Sin tarjeta  ·  Sin permanencia  ·  Activación en menos de 24 horas', font=font('bold', 23), fill=SUCCESS)
    draw.text((166, 808), 'Contacto directo:  [Tu Nombre]  ·  [Tu Teléfono / WhatsApp]  ·  [Tu Correo]', font=font('regular', 21), fill=INK_SOFT)

    draw.text((120, H - 94), 'CCSE Studio · Herramienta educativa independiente · Temario 2026', font=font('regular', 18), fill=(154, 173, 202))
    draw.text((W - 210, H - 94), '08 / 08', font=font('bold', 18), fill=(216, 226, 240))

    img.save(os.path.join(OUT_DIR, 'slide-08.png'), optimize=True)

def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    make_slide_1()
    make_slide_2()
    make_slide_3()
    make_slide_4()
    make_slide_5()
    make_slide_6()
    make_slide_7()
    make_slide_8()
    print(f'OK: 8 diapositivas Full HD (1920x1080) generadas en {OUT_DIR}')

if __name__ == '__main__':
    main()
