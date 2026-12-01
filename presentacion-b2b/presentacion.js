(function () {
  'use strict';

  const SLIDES = [
    {
      src: 'slide-01.png',
      durationSec: 10,
      timing: '0:00 – 0:10 (10 s)',
      title: 'Diapositiva 1 · Portada',
      script: 'Hola, si en tu despacho tramitáis expedientes de nacionalidad española, en 90 segundos te enseño cómo evitar retrasos por el examen CCSE y reforzar la marca de tu firma.'
    },
    {
      src: 'slide-02.png',
      durationSec: 12,
      timing: '0:10 – 0:22 (12 s)',
      title: 'Diapositiva 2 · El Problema',
      script: 'Muchos expedientes de nacionalidad se frenan meses porque el cliente suspende el CCSE usando apps llenas de anuncios, mientras tu equipo pierde tiempo respondiendo dudas básicas y compitiendo solo por precio.'
    },
    {
      src: 'slide-03.png',
      durationSec: 14,
      timing: '0:22 – 0:36 (14 s)',
      title: 'Diapositiva 3 · Co-Branding',
      script: 'Con CCSE Studio entregas a cada cliente acceso a una plataforma web privada con el respaldo de tu firma: «Acceso cortesía de tu despacho». Sin descargas en tiendas, sin anuncios y presente en su móvil cada día.'
    },
    {
      src: 'slide-04.png',
      durationSec: 14,
      timing: '0:36 – 0:50 (14 s)',
      title: 'Diapositiva 4 · Qué Incluye',
      script: 'Cada licencia incluye 300 preguntas 2026 comentadas, simulacros cronometrados con Predictor APTO, Modo Audio manos libres para estudiar en el metro, Mapa Interactivo de España, Chuleta Express y modo 100 % offline.'
    },
    {
      src: 'slide-05.png',
      durationSec: 12,
      timing: '0:50 – 1:02 (12 s)',
      title: 'Diapositiva 5 · Cómo Funciona',
      script: 'Cero carga técnica para tu equipo: en 24 horas activamos tu enlace y código exclusivo. Cuando un cliente contrata contigo, le envías un mensaje de WhatsApp y nuestra Mesa de Ayuda atiende cualquier duda técnica.'
    },
    {
      src: 'slide-06.png',
      durationSec: 12,
      timing: '1:02 – 1:14 (12 s)',
      title: 'Diapositiva 6 · Tarifas y ROI',
      script: 'Puedes elegir packs prepago que no caducan desde 175 € + IVA o el Plan Co-Branded de 99 € al mes. Es menos del 1,5 % de tus honorarios y cerrar un solo expediente adicional cubre toda la inversión anual.'
    },
    {
      src: 'slide-07.png',
      durationSec: 8,
      timing: '1:14 – 1:22 (8 s)',
      title: 'Diapositiva 7 · Garantías',
      script: 'Compromiso total de no competencia: somos únicamente una herramienta educativa independiente, no tramitamos extranjería ni cedemos nunca datos a terceros.'
    },
    {
      src: 'slide-08.png',
      durationSec: 8,
      timing: '1:22 – 1:30 (8 s)',
      title: 'Diapositiva 8 · Piloto Gratuito',
      script: 'No hace falta decidir hoy: te activamos un piloto gratuito con 5 licencias completas para tus próximos clientes esta semana. Solicítalo en ccsestudio.es/partners.'
    }
  ];

  const canvas = document.getElementById('deck-canvas');
  const ctx = canvas.getContext('2d');
  const images = [];
  let current = 0;
  let playing = false;
  let recording = false;

  async function loadAll() {
    for (const s of SLIDES) {
      const img = new Image();
      img.src = s.src;
      await new Promise((res) => {
        img.onload = res;
        img.onerror = res;
      });
      images.push(img);
    }
    drawSlide(0);
  }

  function updateHud(idx) {
    const s = SLIDES[idx];
    document.getElementById('slide-counter').textContent = `${String(idx + 1).padStart(2, '0')} / 0${SLIDES.length}`;
    document.getElementById('prompter-title').textContent = s.title;
    document.getElementById('prompter-timing').textContent = s.timing;
    document.getElementById('prompter-text').textContent = s.script;
  }

  function drawSlide(idx) {
    current = idx;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (images[idx]) ctx.drawImage(images[idx], 0, 0, canvas.width, canvas.height);
    updateHud(idx);
  }

  function crossfade(fromIdx, toIdx, ms = 550) {
    return new Promise((resolve) => {
      const start = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - start) / ms);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
        if (images[fromIdx]) ctx.drawImage(images[fromIdx], 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = t;
        if (images[toIdx]) ctx.drawImage(images[toIdx], 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
        if (t < 1) requestAnimationFrame(frame);
        else {
          current = toIdx;
          updateHud(toIdx);
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function runSequence(onFinish) {
    playing = true;
    drawSlide(0);
    for (let i = 0; i < SLIDES.length; i++) {
      if (!playing) break;
      const holdMs = SLIDES[i].durationSec * 1000;
      const step = 100;
      let elapsed = 0;
      while (elapsed < holdMs && playing) {
        await sleep(step);
        elapsed += step;
      }
      if (playing && i + 1 < SLIDES.length) {
        await crossfade(i, i + 1, 550);
      }
    }
    playing = false;
    if (onFinish) onFinish();
  }

  document.getElementById('btn-prev').addEventListener('click', () => {
    playing = false;
    drawSlide((current - 1 + SLIDES.length) % SLIDES.length);
  });
  document.getElementById('btn-next').addEventListener('click', () => {
    playing = false;
    drawSlide((current + 1) % SLIDES.length);
  });
  document.getElementById('btn-fs').addEventListener('click', () => {
    if (!document.fullscreenElement) canvas.requestFullscreen?.();
    else document.exitFullscreen?.();
  });
  document.getElementById('btn-auto').addEventListener('click', async () => {
    const btn = document.getElementById('btn-auto');
    if (playing) {
      playing = false;
      btn.textContent = '▶ Reproducir 90s';
      return;
    }
    btn.textContent = '■ Detener';
    await runSequence(() => {
      btn.textContent = '▶ Reproducir 90s';
    });
  });

  document.getElementById('btn-record').addEventListener('click', async () => {
    const btn = document.getElementById('btn-record');
    if (recording) return;
    recording = true;
    btn.className = 'btn btn-rec';
    btn.textContent = '● Grabando (90s)...';

    const tracks = [...canvas.captureStream(30).getVideoTracks()];
    let micStream = null;
    if (document.getElementById('chk-mic').checked && navigator.mediaDevices?.getUserMedia) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        tracks.push(...micStream.getAudioTracks());
      } catch {
        alert('No se pudo acceder al micrófono; se grabará solo vídeo.');
      }
    }

    const stream = new MediaStream(tracks);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_500_000 });
    const chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'CCSE-Studio-Presentacion-Despachos-1080p.webm';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      recording = false;
      btn.className = 'btn btn-primary';
      btn.textContent = '● Exportar Vídeo (.webm)';
    };

    rec.start();
    await runSequence(() => rec.stop());
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      playing = false;
      drawSlide(Math.min(SLIDES.length - 1, current + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      playing = false;
      drawSlide(Math.max(0, current - 1));
    }
  });

  loadAll();
})();
