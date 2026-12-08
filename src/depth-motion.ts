/** Shared progressive depth effects; content remains readable without animation. */
export function installDepthMotion(root: ParentNode = document) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const cards = new Set<HTMLElement>();
  const sections = new Set<HTMLElement>();
  const active = new Set<HTMLElement>();
  const listeners: Array<() => void> = [];
  let frame = 0;
  const disabled = () => {
    return false;
  };
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement;
      if (entry.isIntersecting) {
        active.add(el);
        if (cards.has(el) && !el.dataset.arrived && !disabled()) {
          el.dataset.arrived = 'true';
          const siblings = Array.from(el.parentElement?.children || []).filter(node => cards.has(node as HTMLElement)) as HTMLElement[];
          const row = siblings.filter(node => Math.abs(node.offsetTop - el.offsetTop) < 8);
          const rowNumber = [...new Set(siblings.map(node => node.offsetTop))].sort((a,b) => a-b).indexOf(el.offsetTop);
          const index = row.indexOf(el);
          // Alternate left/right/centre and centre/right/left, without shuffling content.
          const order = row.length === 3 ? (rowNumber % 2 ? [2,0,1] : [0,2,1])
            : row.map((_,i) => i % 2 === 0 ? i / 2 : row.length - 1 - Math.floor(i / 2));
          const delay = (order[index] || 0) * 170;
          el.style.setProperty('--reveal-delay', `${delay}ms`);
          el.classList.remove('depth-pending');
          const animation = el.animate([
            { opacity: 0, transform: 'scale(.54)' },
            { opacity: 1, transform: 'scale(1)' }
          ], { duration: 850, delay, fill: 'backwards', easing: 'cubic-bezier(.16,1,.3,1)' });
          listeners.push(() => animation.cancel());
        }
      } else active.delete(el);
    }
    schedule();
  }, { rootMargin: '0px 0px -30px 0px', threshold: .08 });
  function discover() {
    root.querySelectorAll<HTMLElement>('.scene-card,.content-card,.involvement-grid>a,[data-depth-card]').forEach((el, i) => {
      if (cards.has(el)) return;
      cards.add(el); el.classList.add('depth-card'); if (!el.dataset.arrived) el.classList.add('depth-pending'); el.dataset.depthIndex = String(i);
      observer.observe(el);
      const move = (event: PointerEvent) => {
        if (disabled() || !fine.matches) return;
        const rect = el.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
        el.style.setProperty('--rx', `${(y - .5) * -12}deg`);
        el.style.setProperty('--ry', `${(x - .5) * 16}deg`);
        el.style.setProperty('--light-x', `${x * 100}%`);
        el.style.setProperty('--light-y', `${y * 100}%`);
        el.classList.add('depth-active');
      };
      const leave = () => { el.classList.remove('depth-active'); el.style.setProperty('--rx','0deg'); el.style.setProperty('--ry','0deg'); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
      listeners.push(() => { el.removeEventListener('pointermove',move); el.removeEventListener('pointerleave',leave); });
    });
    root.querySelectorAll<HTMLElement>('#about,.content-section,.collection,[data-depth-section]').forEach(el => {
      if (sections.has(el)) return;
      sections.add(el); el.classList.add('depth-section'); observer.observe(el);
    });
  }
  function update() {
    frame = 0;
    document.documentElement.classList.toggle('depth-reduced', disabled());
    for (const el of active) {
      if (!sections.has(el)) continue;
      const rect = el.getBoundingClientRect();
      const p = Math.max(-1, Math.min(1, (innerHeight / 2 - (rect.top + rect.height / 2)) / innerHeight));
      el.style.setProperty('--section-drift', disabled() ? '0px' : `${p * 38}px`);
      el.style.setProperty('--portrait-turn', disabled() ? '0deg' : `${p * -5}deg`);
    }
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  const mutation = new MutationObserver(discover);
  discover(); mutation.observe(root, { childList: true, subtree: true });
  const preferences = new MutationObserver(schedule);
  const toggle = document.querySelector('#motion-toggle, .rm-cinema-bottom button');
  if (toggle) preferences.observe(toggle, { attributes: true, attributeFilter: ['aria-pressed'] });
  window.addEventListener('scroll',schedule,{passive:true}); window.addEventListener('resize',schedule);
  motion.addEventListener('change',schedule);
  return () => { observer.disconnect(); mutation.disconnect(); preferences.disconnect(); cancelAnimationFrame(frame); listeners.forEach(fn=>fn()); window.removeEventListener('scroll',schedule); window.removeEventListener('resize',schedule); motion.removeEventListener('change',schedule); };
}
