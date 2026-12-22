import { prefs } from './SoftPanel.js';
export function radio() {
  const box = document.querySelector('#radio');
  const player = new Audio();
  player.preload = 'none';
  const saved = JSON.parse(localStorage.getItem('et-radio') || '{}');
  let tracks = [],
    index = 0,
    on = saved.on || false,
    mix = saved.mix || false;
  box.innerHTML =
    '<strong id="song">Музыка</strong><div class="row"><button id="prior" aria-label="Предыдущая">‹</button><button id="listen">Играть</button><button id="next" aria-label="Следующая">›</button><button id="mix">Микс</button></div><label>Громкость <input type="range" id="volume" min="0" max="1" step=".02"></label>';
  const $ = (id) => box.querySelector('#' + id);
  let gain, ctx;
  const volume = $('volume');
  volume.value = saved.volume ?? 0.4;
  function adjust() {
    if (gain) gain.gain.value = prefs.master * +volume.value;
    else player.volume = prefs.master * +volume.value;
  }
  window.addEventListener('mixchange', adjust);
  volume.oninput = () => {
    adjust();
    save();
  };
  const save = () =>
    localStorage.setItem('et-radio', JSON.stringify({ on, mix, index, volume: +volume.value }));
  function show() {
    $('song').textContent = tracks[index]?.title || 'Нет треков в public/music';
    $('mix').classList.toggle('active', mix);
    $('listen').textContent = on ? 'Пауза' : 'Играть';
  }
  function play() {
    if (!tracks.length) return;
    if (!ctx && window.AudioContext) {
      try {
        ctx = new AudioContext();
        player.volume = 1;
        gain = ctx.createGain();
        ctx.createMediaElementSource(player).connect(gain).connect(ctx.destination);
      } catch {
        gain = null;
      }
    }
    ctx?.resume().catch(() => {});
    adjust();
    const src = new URL(tracks[index].src, document.baseURI).href;
    if (player.src !== src) player.src = src;
    on = true;
    show();
    save();
    player.play().catch((e) => {
      if (e.name !== 'AbortError') {
        on = false;
        show();
        $('song').textContent = 'Трек недоступен · ' + tracks[index].title;
      }
    });
  }
  function step(delta) {
    if (!tracks.length) return;
    index = (index + delta + tracks.length) % tracks.length;
    player.currentTime = 0;
    play();
  }
  $('next').onclick = () => step(1);
  $('prior').onclick = () => step(-1);
  $('mix').onclick = () => {
    mix = !mix;
    show();
    save();
  };
  player.onended = () => step(mix ? 1 + Math.floor(Math.random() * (tracks.length - 1)) : 1);
  $('listen').onclick = () => {
    if (on) {
      on = false;
      player.pause();
      save();
      show();
    } else play();
  };
  box.hidden = true;
  if (import.meta.env.PROD)
    fetch('./tracks.json')
      .then((r) => r.json())
      .then((list) => {
        tracks = list;
        index = tracks[saved.index] ? saved.index : 0;
        box.hidden = false;
        if (!tracks.length) box.classList.add('empty');
        show();
        if (on && tracks.length)
          window.addEventListener(
            'click',
            () => {
              if (on && player.paused) play();
            },
            { once: true },
          );
      })
      .catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) player.pause();
  });
  return () => {
    if (on && player.paused) play();
  };
}
