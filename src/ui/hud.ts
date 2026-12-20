export interface Hud {
  update(scroll: number): void;
  dispose(): void;
}

/** Scroll progress thresholds where the active station changes. */
const STATION_BOUNDARIES = [0.125, 0.375, 0.625, 0.875] as const;

/**
 * DOM-side polish: scroll progress bar, active nav state, station rail,
 * reveal-on-scroll, pointer 3D tilt on cards and the footer year.
 */
export function initHud(reducedMotion: boolean): Hud {
  const progressBar = document.querySelector<HTMLElement>('[data-progress]');
  const header = document.querySelector<HTMLElement>('[data-header]');
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-link]'));
  const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-section]'));
  const revealTargets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  const stationDots = Array.from(document.querySelectorAll<HTMLElement>('[data-station-dot]'));

  const year = document.querySelector<HTMLElement>('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  // --- Reveal on scroll ---------------------------------------------------
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      }
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.12 },
  );
  revealTargets.forEach((target) => revealObserver.observe(target));

  // --- Active nav link ----------------------------------------------------
  const activeObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const id = entry.target.id;
        for (const link of navLinks) {
          link.classList.toggle('is-active', link.hash === `#${id}`);
        }
      }
    },
    { rootMargin: '-45% 0px -45% 0px', threshold: 0 },
  );
  sections.forEach((section) => activeObserver.observe(section));

  // --- Pointer 3D tilt on cards ------------------------------------------
  const tiltController = new AbortController();
  const canHover =
    !reducedMotion && typeof window.matchMedia === 'function' && !window.matchMedia('(hover: none)').matches;

  if (canHover) {
    const signal = tiltController.signal;
    for (const target of document.querySelectorAll<HTMLElement>('[data-tilt]')) {
      target.addEventListener(
        'pointermove',
        (event) => {
          const rect = target.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          const px = (event.clientX - rect.left) / rect.width - 0.5;
          const py = (event.clientY - rect.top) / rect.height - 0.5;
          target.style.setProperty('--tilt-x', `${(-py * 3.5).toFixed(2)}deg`);
          target.style.setProperty('--tilt-y', `${(px * 5).toFixed(2)}deg`);
        },
        { signal, passive: true },
      );
      target.addEventListener(
        'pointerleave',
        () => {
          target.style.setProperty('--tilt-x', '0deg');
          target.style.setProperty('--tilt-y', '0deg');
        },
        { signal },
      );
    }
  }

  let lastValue = -1;
  let lastStation = -1;

  return {
    update: (scroll) => {
      const value = Math.round(scroll * 1000) / 1000;
      if (value !== lastValue) {
        lastValue = value;
        if (progressBar) progressBar.style.transform = `scaleX(${value})`;
        header?.classList.toggle('is-scrolled', value > 0.02);
      }

      let station = 0;
      for (const boundary of STATION_BOUNDARIES) {
        if (value >= boundary) station += 1;
      }
      if (station !== lastStation) {
        lastStation = station;
        for (let index = 0; index < stationDots.length; index += 1) {
          const dot = stationDots[index];
          if (!dot) continue;
          const active = index === station;
          dot.classList.toggle('is-active', active);
          if (active) dot.setAttribute('aria-current', 'true');
          else dot.removeAttribute('aria-current');
        }
      }
    },
    dispose: () => {
      revealObserver.disconnect();
      activeObserver.disconnect();
      tiltController.abort();
    },
  };
}
