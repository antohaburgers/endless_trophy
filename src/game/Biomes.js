// Geometry plans are immutable with respect to the weather. SI except slope angles.
export const climate = {
  temperature: 18, rain: 0, snowfall: 0, moisture: 0, water: 0, snow: 0,
  freeze: 0, thaw: 0, materials: {}, vegetation: 'summer', waterState: 'open',
};
export const winter = {
  mud:'powder', deep:'deepSnow', haul:'frozenRuts', bog:'frozenPeat',
  pond:'slush', field:'virginSnow', river:'ice', climb:'packedSnow', crag:'glaze',
};
export function cover(plan, x, z, weather = climate) {
  const local = plan.soilAt?.(x,z);
  const override = weather.materials[plan.type];
  return {temperature:weather.temperature, waterState:weather.waterState,
    vegetation:weather.vegetation, material:plan.type, depth:0, bearing:1, grip:1,
    ...local, ...override, moisture:Math.min(1,(local?.moisture||0)+weather.moisture)};
}
export const labels = {
  haul:'Лесовозная дорога', bank:'Косогор', narrow:'Узкий проезд', scour:'Косая промоина',
  climb:'Тяговый подъём', crag:'Каменный подъём', bog:'Торфяное болото', deep:'Тяжёлая грязь',
  pond:'Затопленная яма', mire:'Грязевой подъём', field:'Разнотравье', river:'Переправа',
};
export function describe(type, difficulty, random) {
  const variant = Math.floor(random()*5);
  const grade = [12,20,30,40][difficulty] + random()*(difficulty===3?15:9);
  return {type,difficulty,variant,grade,camber:[10,13,19,30][difficulty]+random()*9,
    width:[4.3,2.8,2.2,1.8][difficulty]+random()*[0,.7,.6,.4][difficulty],
    direction:random()<.5?-1:1, rough:random()<.5, flooded:random()<.55};
}
