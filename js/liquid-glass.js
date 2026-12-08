/* Local liquid-glass enhancement. No dependencies or remote assets.
 * Visual inspiration: xiaofangstudio/liquid-glass-web and shuding/liquid-glass.
 * Original pixel-space edge map implementation for the blog's existing UI. */
(() => {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const desktop = matchMedia('(min-width: 761px) and (pointer: fine)');
  const chromium = /(?:Chrome|Chromium|Edg)\//.test(navigator.userAgent);
  const svgNode = (name, attrs) => {
    const node = document.createElementNS(ns, name);
    Object.entries(attrs || {}).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  const definitions = svgNode('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
  definitions.style.cssText = 'position:absolute;pointer-events:none;overflow:hidden';
  const defs = svgNode('defs');
  definitions.append(defs);
  document.body.append(definitions);

  // Signed distance to a rounded rectangle, measured in CSS pixels.
  function distance(x, y, width, height, radius) {
    const qx = Math.abs(x - width / 2) - width / 2 + radius;
    const qy = Math.abs(y - height / 2) - height / 2 + radius;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  }
  document.querySelectorAll('.header-inner, .m-search, .m-music, .m-clock, .m-calendar').forEach((host, index) => {
    const surface = document.createElement('span');
    surface.className = 'lg-surface';
    surface.setAttribute('aria-hidden', 'true');
    host.prepend(surface);
    host.classList.add('lg-host');
    const id = 'blog-glass-' + index;
    const filter = svgNode('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' });
    const map = svgNode('feImage', { result: 'edge-map', preserveAspectRatio: 'none' });
    const displace = svgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'edge-map', xChannelSelector: 'R', yChannelSelector: 'G', scale: 16 });
    filter.append(map, displace);
    defs.append(filter);
    let lastSize = '', scheduled = false;
    function update() {
      scheduled = false;
      const width = host.offsetWidth, height = host.offsetHeight;
      const useRefraction = chromium && desktop.matches && !transparency.matches;
      const key = [width, height, useRefraction].join(':');
      if (key === lastSize || !width || !height) return;
      lastSize = key;
      surface.style.removeProperty('--lg-filter');
      host.dataset.glass = 'frosted';
      if (!useRefraction) return;
      try {
        // Cap the map at 480px across: regenerate only when dimensions change.
        const ratio = Math.min(1, 480 / width, 320 / height);
        const w = Math.max(2, Math.round(width * ratio));
        const h = Math.max(2, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const context = canvas.getContext('2d');
        if (!context) return;
        const pixels = context.createImageData(w, h);
        const radius = Math.min(parseFloat(getComputedStyle(host).borderRadius) || 24, height / 2);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const px = (x + .5) / w * width, py = (y + .5) / h * height;
          const d = distance(px, py, width, height, radius);
          const nx = distance(px + .5, py, width, height, radius) - distance(px - .5, py, width, height, radius);
          const ny = distance(px, py + .5, width, height, radius) - distance(px, py - .5, width, height, radius);
          const normal = Math.hypot(nx, ny) || 1;
          const edge = d <= 0 ? Math.exp(d / 5) * .43 : 0;
          const offset = (y * w + x) * 4;
          pixels.data[offset] = Math.round((.5 + nx / normal * edge) * 255);
          pixels.data[offset + 1] = Math.round((.5 + ny / normal * edge) * 255);
          pixels.data[offset + 2] = 128;
          pixels.data[offset + 3] = 255;
        }
        context.putImageData(pixels, 0, 0);
        filter.setAttribute('width', width); filter.setAttribute('height', height);
        map.setAttribute('width', width); map.setAttribute('height', height);
        map.setAttribute('href', canvas.toDataURL());
        const blur = host.matches('.m-card') ? 12 : 2;
        surface.style.setProperty('--lg-filter', `url(#${id}) blur(${blur}px) saturate(140%)`);
        host.dataset.glass = 'refracted';
      } catch (_) { /* CSS frosted glass remains available if canvas is unavailable. */ }
    }
    const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(update); } };
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(host);
    else addEventListener('resize', schedule, { passive: true });
    desktop.addEventListener('change', schedule);
    transparency.addEventListener('change', schedule);
    update();
  });
  // Every glass panel gets the same pointer halo, independently of SVG refraction.
  // The overlay cannot intercept links, text selection or player controls.
  document.querySelectorAll('.header-inner, .m-search, .m-card, .post-block, .blog-card, .m-photo-card, .m-note').forEach(host => {
    const glow = document.createElement('span');
    glow.className = 'lg-glow';
    glow.setAttribute('aria-hidden', 'true');
    host.append(glow);
    host.classList.add('lg-glow-host');
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    let point = null, frame = 0;
    const track = event => {
      if (event.pointerType !== 'mouse') return;
      point = { x: event.clientX, y: event.clientY };
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!point) return;
        const rect = host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        host.style.setProperty('--lg-x', reduced.matches ? '50%' : (point.x - rect.left) / rect.width * 100 + '%');
        host.style.setProperty('--lg-y', reduced.matches ? '50%' : (point.y - rect.top) / rect.height * 100 + '%');
        host.dataset.glowActive = 'true';
      });
    };
    const clear = () => {
      point = null;
      cancelAnimationFrame(frame);
      frame = 0;
      delete host.dataset.glowActive;
    };
    host.addEventListener('pointerenter', track, { passive: true });
    host.addEventListener('pointermove', track, { passive: true });
    host.addEventListener('pointerleave', clear, { passive: true });
    host.addEventListener('pointercancel', clear, { passive: true });
    addEventListener('blur', clear);
  });
  document.querySelectorAll('#menu a, .m-theme-toggle, .m-nav-grid a, .m-player-buttons button, .m-category-index a').forEach(control => {
    control.classList.add('lg-control');
    let animation;
    const release = () => {
      if (reduced.matches || !control.animate) return;
      if (animation) animation.cancel();
      animation = control.animate([{ transform: 'scale(.96, 1.03)' }, { transform: 'scale(1.025, .985)', offset: .45 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' });
    };
    control.addEventListener('pointerdown', event => {
      if (event.button !== 0 || reduced.matches || !control.animate) return;
      if (animation) animation.cancel();
      animation = control.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035, .94)' }], { duration: 120, fill: 'forwards' });
    }, { passive: true });
    control.addEventListener('pointerup', release, { passive: true });
    control.addEventListener('pointercancel', release, { passive: true });
    control.addEventListener('pointerleave', () => { if (animation) { animation.cancel(); animation = null; } }, { passive: true });
  });
})();
