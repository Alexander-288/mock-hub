(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const clamp01 = (value) => Math.max(0, Math.min(1, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpRect = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
  const center = (r) => [r.x + r.w / 2, r.y + r.h / 2];

  const easeOutBack = (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
  const easeOut = (p) => 1 - (1 - p) ** 3;

  function addFilters() {
    if (document.getElementById('liquid-goo')) return;
    const holder = document.createElement('div');
    holder.innerHTML = `
      <svg width="0" height="0" style="position:absolute" aria-hidden="true">
        <filter id="liquid-goo" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"/>
        </filter>
        <filter id="liquid-goo-soft" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="8"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"/>
        </filter>
      </svg>`;
    document.body.prepend(holder.firstElementChild);
  }

  function create(layer) {
    addFilters();
    const part = (className) => {
      const el = document.createElement('span');
      el.className = className;
      layer.append(el);
      return el;
    };
    const tail = part('liquid-drop');
    const bridge = part('liquid-bridge');
    const head = part('liquid-drop');

    let headRect = null;
    let tailRect = null;
    let frameId = 0;

    function drawDrop(el, r, scaleX = 1, scaleY = 1) {
      el.style.width = `${Math.max(0, r.w)}px`;
      el.style.height = `${Math.max(0, r.h)}px`;
      el.style.translate = `${r.x}px ${r.y}px`;
      el.style.scale = `${scaleX} ${scaleY}`;
    }

    function drawBridge(a, b, thickness) {
      const [ax, ay] = center(a);
      const [bx, by] = center(b);
      const length = Math.hypot(bx - ax, by - ay);
      bridge.style.width = `${length}px`;
      bridge.style.height = `${thickness}px`;
      bridge.style.translate = `${ax}px ${ay - thickness / 2}px`;
      bridge.style.rotate = `${Math.atan2(by - ay, bx - ax)}rad`;
    }

    function stop() {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }

    function set(rect) {
      stop();
      headRect = tailRect = rect;
      drawDrop(head, rect);
      drawDrop(tail, rect);
      drawBridge(rect, rect, 0);
    }

    function run(duration, delay, step) {
      stop();
      const start = performance.now() + delay;
      const tick = (now) => {
        const t = clamp01((now - start) / duration);
        step(t);
        frameId = t < 1 ? requestAnimationFrame(tick) : 0;
      };
      frameId = requestAnimationFrame(tick);
    }

    function pour(to, { intensity = 1 } = {}) {
      if (!headRect || reducedMotion.matches) {
        set(to);
        return;
      }
      const fromHead = headRect;
      const fromTail = tailRect;
      const [fx, fy] = center(fromHead);
      const [tx, ty] = center(to);
      const distance = Math.hypot(tx - fx, ty - fy);
      if (distance < 1 && Math.abs(fromHead.w - to.w) < 1) {
        set(to);
        return;
      }
      const horizontal = Math.abs(tx - fx) >= Math.abs(ty - fy);
      const thickness = Math.min(fromHead.h, to.h, fromHead.w, to.w);
      const duration = Math.min(260 + distance * 0.55, 480) * (0.6 + 0.4 * intensity);
      const maxTrail = Math.max(thickness * 1.5 * intensity, 6);

      run(duration, 0, (t) => {
        const headT = clamp01(t / 0.6);
        const tailT = easeOut(clamp01((t - 0.15) / 0.6));
        headRect = lerpRect(fromHead, to, easeOutBack(headT));
        tailRect = lerpRect(fromTail, to, tailT);

        const [hx, hy] = center(headRect);
        const [cx, cy] = center(tailRect);
        const trail = Math.hypot(hx - cx, hy - cy);
        if (trail > maxTrail) {
          const pull = 1 - maxTrail / trail;
          tailRect = { ...tailRect, x: tailRect.x + (hx - cx) * pull, y: tailRect.y + (hy - cy) * pull };
        }

        let stretch = 0.18 * intensity * Math.sin(Math.PI * headT);
        if (t > 0.6) {
          const settle = (t - 0.6) / 0.4;
          stretch = -0.1 * intensity * Math.sin(settle * Math.PI * 2) * (1 - settle);
        }
        const along = 1 + stretch;
        const across = 1 - stretch * 0.7;
        drawDrop(head, headRect, horizontal ? along : across, horizontal ? across : along);

        const tailScale = 1 - 0.3 * intensity * Math.sin(Math.PI * tailT);
        drawDrop(tail, tailRect, tailScale, tailScale);
        drawBridge(tailRect, headRect, thickness * (0.85 - 0.4 * intensity * Math.sin(Math.PI * t)));

        if (t === 1) set(to);
      });
    }

    function glide(to, duration = 450, delay = 0) {
      if (!headRect || reducedMotion.matches) {
        set(to);
        return;
      }
      const from = headRect;
      run(duration, delay, (t) => {
        const r = lerpRect(from, to, easeOutBack(t));
        headRect = tailRect = r;
        drawDrop(head, r);
        drawDrop(tail, r);
        drawBridge(r, r, 0);
        if (t === 1) set(to);
      });
    }

    return { set, pour, glide };
  }

  window.Liquid = { create, addFilters };
})();
