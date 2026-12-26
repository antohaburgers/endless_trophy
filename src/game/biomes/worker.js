import { technicalLandscape,technicalPlan } from '../TechnicalTerrain.js';
import { applyExploration, Exploration } from '../Exploration.js';
import { naturalPlan } from '../NaturalWorld.js';
import { bakeTerrain } from '../TerrainBake.js';
let region, techLand, techSeed;
self.onmessage = ({data: message}) => {
  if(message.region){region=Object.assign(Object.create(Exploration.prototype),message.region);return;}
  const {seed,index,technicalPlus}=message;
  if(technicalPlus && (!techLand||techSeed!==seed||techLand.winter!==!!message.winter)){techSeed=seed;techLand=technicalLandscape(seed,null,message.winter);}
  const plan = technicalPlus?technicalPlan(seed,index,techLand):naturalPlan(seed,index);
  if(region&&!technicalPlus)applyExploration(plan,region);
  const steps = bakeTerrain(plan);
  let result;
  do {
    result = steps.next();
  } while (!result.done);
  const data = result.value;
  delete data.indices; // Fixed topology already exists on the receiving thread.
  self.postMessage({ ...data, index, field: plan.field }, [
    ...(plan.field?[plan.field.buffer]:[]),
    ...(data.snow?[data.snow.buffer]:[]),
    ...(data.profiles?[data.profiles.buffer]:[]),
    ...(data.basins?Object.values(data.basins).map(a=>a.buffer):[]),
    data.vertices.buffer,
    data.colors.buffer,
    data.samples.buffer,
    data.wet.buffer,
    ...(data.wings?[data.wings.pos.buffer,data.wings.rgb.buffer,data.wings.faces.buffer]:[]),
  ]);
};
