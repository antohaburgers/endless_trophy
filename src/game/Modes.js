import { SaveManager } from './SaveManager.js';

// The original game keeps its pre-menu storage key. New worlds never migrate that slot.
export const journeys = [
  { id: 'technical', name: 'Extreme Terrain', hint: 'Броды, грязь и каменные ступени' },
  { id: 'polar', name: 'Полярная ночь', hint: 'Зимник, наледь и снежная целина' },
  { id: 'classic', name: 'Классика+', hint: 'Извилистая лесная дорога' },
  { id: 'legacy', name: 'Wild Terrain', hint: 'Старая трасса с болотами и реками' },
  { id: 'natural', name: 'Дикий край', hint: 'Свободная езда в широкой долине' },
  { id: 'explore', name: 'Поиск флажков', hint: 'Дорожная сеть и компас' },
];
const preference = 'endless-trophy.mode.v1';
const find = id => journeys.find(mode => mode.id === id);
const slot = id => id === 'technical' ? undefined : 'et.' + id + '.journey.1';

export function resolveMode(params, trial, storage) {
  const test = trial ? 'technical' : find(params.get('world'))?.id;
  const seed = Number(params.get('seed') || 2718) >>> 0;
  const chosen = test || (params.get('mode') ?? storage.getItem(preference));
  const mode = find(chosen) || journeys[0];
  const key = test ? 'endless-trophy.test.' + test + '.' + seed : slot(mode.id);
  return { ...mode, test, seed, saves: new SaveManager(storage, key) };
}

export function bindModes(mode, params, trial, isYard) {
  const get = id => document.getElementById(id);
  const panel = get('modePicker');
  const list = get('routes');
  if (!mode.test) {
    try { localStorage.setItem(preference, mode.id); } catch { /* Full storage must not block launch. */ }
  }
  const options = journeys.map(route => {
    const link = document.createElement('a');
    link.href = '?mode=' + route.id;
    link.dataset.route = route.id;
    link.innerHTML = '<strong></strong><small></small><span></span>';
    link.querySelector('strong').textContent = route.name;
    link.querySelector('small').textContent = route.hint;
    link.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (link.hasAttribute('aria-current')) panel.close();
      else location.replace(link.href);
    };
    list.append(link);
    return { route, link, saves: new SaveManager(localStorage, slot(route.id)) };
  });
  function open() {
    for (const { route, link, saves } of options) {
      const current = !mode.test && !isYard() && route.id === mode.id;
      if (current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
      const saved = saves.load();
      const metres = Math.max(0, Math.floor(saved?.progress || 0));
      link.querySelector('span').textContent = [
        current ? '✓' : '', saved ? metres.toLocaleString('ru') + ' м' : ''
      ].filter(Boolean).join(' ') || '›';
    }
    get('pickYard').disabled = isYard();
    panel.showModal();
    panel.scrollTop = 0;
  }
  get('pickMode').onclick = get('settingMode').onclick = open;
  get('closeModes').onclick = () => panel.close();
  get('pickTrial').onclick = () => {
    panel.close();
    get('terrainPicker').showModal();
  };
  get('terrainPicker').addEventListener('close', open);
  get('pickYard').onclick = () => {
    panel.close();
    if (trial) location.replace('?yard=1');
    else get('labToggle').click();
  };
  if (params.get('modes') === '1') open();
  if (!trial && params.get('yard') === '1') get('labToggle').click();
}
