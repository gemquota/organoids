const STORAGE_KEY = 'organoids.simulationSliders.v1';

const readStore = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; }
  catch { return {}; }
};
const writeStore = value => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); }
  catch { /* Storage may be unavailable in private browsing. */ }
};

export function enhanceSimulationSliderDrawer({ root, params, onChange = () => {}, onReset = () => {} }) {
  if (!root || !params) throw new TypeError('Slider drawer requires a root and parameter object');
  const saved = readStore();
  const controls = [...root.querySelectorAll('input[type="range"]')];
  const defaults = new Map();
  const groups = [...root.querySelectorAll('.setting-group')];

  root.classList.add('simulation-slider-drawer');
  root.insertAdjacentHTML('afterbegin', '<div class="slider-drawer-toolbar"><span>LIVE PARAMETERS</span><div class="slider-drawer-actions"><button type="button" data-slider-reset-ranges>RESET RANGES</button><button type="button" data-slider-reset>RESET ALL</button></div></div>');
  root.insertAdjacentHTML('beforeend', '<p class="slider-drawer-help">Drag to adjust · Hold a slider to edit its range · Changes save automatically</p>');

  const persist = () => {
    const state = { values: {}, ranges: {}, collapsed: {} };
    for (const input of controls) {
      state.values[input.id] = Number(input.value);
      state.ranges[input.id] = { min: Number(input.min), max: Number(input.max), step: input.step };
    }
    groups.forEach((group, index) => { state.collapsed[index] = group.classList.contains('is-collapsed'); });
    writeStore(state);
  };

  for (const group of groups) {
    const heading = group.querySelector('.setting-title');
    if (!heading) continue;
    const label = heading.textContent.trim();
    heading.setAttribute('role', 'button');
    heading.setAttribute('tabindex', '0');
    heading.setAttribute('aria-expanded', 'true');
    heading.insertAdjacentHTML('beforeend', '<span class="group-chevron" aria-hidden="true">▾</span>');
    const toggle = () => {
      const collapsed = group.classList.toggle('is-collapsed');
      heading.setAttribute('aria-expanded', String(!collapsed));
      persist();
    };
    heading.addEventListener('click', toggle);
    heading.addEventListener('keydown', event => {
      if (event.target !== heading) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
    });
    const reset = document.createElement('button');
    reset.type = 'button'; reset.className = 'group-reset'; reset.textContent = 'RESET';
    reset.title = 'Reset ' + label + ' parameters';
    reset.addEventListener('click', event => {
      event.stopPropagation();
      for (const input of group.querySelectorAll('input[type="range"]')) {
        const value = defaults.get(input.id);
        if (value === undefined) continue;
        input.value = String(value); input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      persist();
    });
    heading.append(reset);
  }

  for (const input of controls) {
    const output = root.querySelector('#' + CSS.escape(input.id + 'Value'));
    const defaultValue = Number(input.dataset.default ?? input.defaultValue ?? input.value);
    input.dataset.default = String(defaultValue);
    input.dataset.min = input.getAttribute('min') ?? '0';
    input.dataset.max = input.getAttribute('max') ?? '100';
    input.dataset.step = input.getAttribute('step') ?? '1';
    defaults.set(input.id, defaultValue);
    const range = saved.ranges?.[input.id];
    if (range && Number.isFinite(range.min) && Number.isFinite(range.max) && range.min < range.max) {
      input.min = String(range.min); input.max = String(range.max);
      if (range.step) input.step = range.step;
    }
    const value = saved.values?.[input.id];
    if (Number.isFinite(value)) input.value = String(Math.max(Number(input.min), Math.min(Number(input.max), value)));
    const row = input.closest('.range-control');
    const limits = document.createElement('div');
    limits.className = 'slider-limits';
    const min = document.createElement('span'); const max = document.createElement('span');
    min.className = 'slider-min'; max.className = 'slider-max';
    limits.append(min, max); row.append(limits);
    const format = n => Number(n).toLocaleString(undefined, { maximumFractionDigits: 5 });
    const refresh = () => {
      if (output) output.textContent = format(input.value);
      min.textContent = format(input.min); max.textContent = format(input.max);
    };
    const apply = () => {
      const next = Number(input.value);
      params[input.id] = next;
      refresh(); persist(); onChange(input.id, next);
    };
    input.addEventListener('input', apply);
    input.addEventListener('change', apply);

    let holdTimer = 0, held = false;
    const startHold = () => {
      held = false;
      holdTimer = setTimeout(() => {
        held = true;
        const nextMin = prompt('Minimum value for ' + input.labels?.[0]?.textContent.trim() + ':', input.min);
        if (nextMin === null) return;
        const nextMax = prompt('Maximum value for ' + input.labels?.[0]?.textContent.trim() + ':', input.max);
        if (nextMax === null) return;
        const low = Number(nextMin), high = Number(nextMax);
        if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) {
          alert('Enter valid bounds. Minimum must be less than maximum.');
          return;
        }
        input.min = String(low); input.max = String(high);
        input.value = String(Math.max(low, Math.min(high, Number(input.value))));
        refresh(); apply();
      }, 650);
    };
    const stopHold = () => clearTimeout(holdTimer);
    input.addEventListener('pointerdown', startHold);
    for (const event of ['pointerup', 'pointercancel', 'pointerleave']) input.addEventListener(event, stopHold);
    input.addEventListener('contextmenu', event => { event.preventDefault(); startHold(); setTimeout(stopHold, 700); });
    refresh();
    params[input.id] = Number(input.value);
  }

  groups.forEach((group, index) => {
    if (saved.collapsed?.[index]) {
      group.classList.add('is-collapsed');
      group.querySelector('.setting-title')?.setAttribute('aria-expanded', 'false');
    }
  });

  root.querySelector('[data-slider-reset-ranges]')?.addEventListener('click', () => {
    for (const input of controls) {
      input.min = input.dataset.min;
      input.max = input.dataset.max;
      input.step = input.dataset.step;
      input.value = String(Math.max(Number(input.min), Math.min(Number(input.max), Number(input.value))));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    persist();
  });
  root.querySelector('[data-slider-reset]')?.addEventListener('click', () => {
    for (const input of controls) {
      input.min = input.dataset.min || input.getAttribute('min');
      input.max = input.dataset.max || input.getAttribute('max');
      input.step = input.dataset.step || input.getAttribute('step');
      input.value = String(defaults.get(input.id));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    onReset();
    persist();
  });
  persist();
  return { persist, defaults };
}

// Expose the browser entry point for the inline simulation module.
if (typeof globalThis !== 'undefined') globalThis.enhanceSimulationSliderDrawer = enhanceSimulationSliderDrawer;
