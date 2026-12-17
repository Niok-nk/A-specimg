/**
 * Inclinacion 3D del logo al mover el puntero.
 * Archivo externo en /scripts para cumplir la CSP (`script-src 'self'`).
 */
(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  for (const logo of document.querySelectorAll('.logo[data-tilt]')) {
    const art = logo.querySelector('.logo__art');
    if (!art) continue;

    let frame = 0;
    let next = null;

    const render = () => {
      frame = 0;
      if (!next) return;

      const { x, y } = next;
      art.style.setProperty('--mx', `${(x * 100).toFixed(2)}%`);
      art.style.setProperty('--my', `${(y * 100).toFixed(2)}%`);
      art.style.setProperty('--ry', `${((x - 0.5) * 7).toFixed(2)}deg`);
      art.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
    };

    logo.addEventListener('pointermove', (event) => {
      if (reduceMotion.matches || event.pointerType === 'touch') return;

      const rect = art.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      next = {
        x: Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1),
        y: Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1),
      };

      if (!frame) frame = requestAnimationFrame(render);
    });

    const reset = () => {
      next = null;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      art.style.setProperty('--rx', '0deg');
      art.style.setProperty('--ry', '0deg');
      art.style.setProperty('--mx', '50%');
      art.style.setProperty('--my', '50%');
    };

    logo.addEventListener('pointerleave', reset);
    logo.addEventListener('blur', reset);
  }
})();
