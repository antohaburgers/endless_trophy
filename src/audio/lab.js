import { Environment, clips, zones, terrain } from "./environment.js";
const $ = (id) => document.getElementById(id);
const titles =
  "Лес|Луг|Болото|Горы|Грунт|Гравий|Камни|Трава|Песок|Грязь|Топь|Лужа|Брод|Брёвна|Снег|Берег|Ручей|Река|Пороги|Всасывание|Комья|Всплеск|Капли|Ветки|Кусты|Бревно|Ствол|Дятел|Утки|Осыпь|Подвеска|Отбойник|Днище|Трос|Лебёдка".split(
    "|",
  );
function select(panel, id, list) {
  const el = document.createElement("select");
  el.id = id;
  el.ariaLabel = $(panel).querySelector("h2").textContent;
  for (const name of list)
    el.add(
      new Option(
        name === "wet" ? "Влажный грунт" : titles[clips.indexOf(name)],
        name,
      ),
    );
  $(panel).append(el);
}
select("drive", "surface", terrain);
select("place", "zone", [...zones, "river"]);
select("solo", "clip", clips);
const state = JSON.parse(localStorage.getItem("et-lab-mix") || "{}");
function range(panel, key, title, max, value, min = 0) {
  const l = document.createElement("label");
  l.innerHTML =
    title +
    '<output></output><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" id="' +
    key +
    '">';
  const input = l.lastChild;
  input.value = state[key] ?? value;
  input.oninput = () => {
    l.firstChild.nextSibling.value = input.value;
    state[key] = +input.value;
    localStorage.setItem("et-lab-mix", JSON.stringify(state));
  };
  input.oninput();
  $(panel).append(l);
}
range("drive", "speed", "Скорость, км/ч", 90, 12);
range("drive", "slip", "Пробуксовка, %", 100, 0);
range("drive", "sink", "Грязь, см", 80, 35);
range("drive", "depth", "Вода, см", 120, 15);
range("place", "wind", "Ветер, %", 100, 50);
range("place", "flow", "Течение, см/с", 300, 110);
range("place", "distance", "До реки, м", 75, 10);
range("place", "angle", "Поворот, °", 180, 0, -180);
const prefs = {};
for (const [k, l] of Object.entries({
  master: "Общая",
  land: "Поверхности",
  mud: "Грязь",
  nature: "Природа",
  water: "Вода",
  mechanics: "Механика",
}))
  range("mix", k, l, 100, 80);
let ctx, env, solo;
const pos = { x: 0, z: -5 },
  wheel = { i: 0, hub: pos, contact: true, FnAvg: 5000, c: 0 };
async function start() {
  if (!ctx) {
    ctx = new AudioContext();
    env = new Environment(ctx, prefs);
    env.ready.then(() => {
      $("status").textContent =
        "Загружено " + Object.keys(env.bank).length + " из " + clips.length;
    });
  }
  await ctx.resume();
  $("toggle").textContent = "Пауза";
}
$("toggle").onclick = async () => {
  if (ctx?.state === "running") {
    await ctx.suspend();
    $("toggle").textContent = "Включить звук";
  } else await start();
};
$("listen").onclick = async () => {
  await start();
  await env.ready;
  solo?.stop();
  const b = env.bank[$("clip").value]?.b;
  if (!b) return;
  const s = (solo = ctx.createBufferSource()),
    g = ctx.createGain();
  g.gain.value = state.master / 125;
  s.buffer = b;
  s.connect(g).connect(ctx.destination);
  s.onended = () => {
    if (solo === s) solo = null;
    g.disconnect();
  };
  s.start();
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && ctx?.state === "running") $("toggle").click();
});
setInterval(() => {
  if (ctx?.state !== "running") return;
  for (const k of ["master", "nature", "water", "mud", "mechanics", "land"])
    prefs[k] = state[k] / 100;
  if (solo) {
    prefs.master = 0;
    for (const s of env.active.values())
      s.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
  }
  const zone = $("zone").value,
    a = (state.angle * Math.PI) / 180;
  const speed = state.speed / 3.6,
    material = $("surface").value;
  Object.assign(wheel, {
    material,
    depth: state.depth / 100,
    sink: state.sink / 100,
    slipVel: state.slip * 0.07,
  });
  env.update(
    { x: 0, y: 0, z: 0, rx: Math.cos(a), rz: Math.sin(a) },
    {
      [zone]: 1,
      wind: state.wind / 100,
      flow: state.flow / 100,
      water: zone === "river" ? { x: 0, z: -state.distance } : null,
    },
    {
      speed,
      pos,
      wheels: [wheel],
      R: 1,
      drivetrain: { w: [0, 0, speed + wheel.slipVel] },
    },
  );
}, 50);
