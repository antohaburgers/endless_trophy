import { foothills } from './Backdrop.js';
import * as T from 'three';
import { mulberry32 } from '../world/noise.js';

const dummy = new T.Object3D(),
  color = new T.Color();
export function terrainColor(plan, x, z, h, n) {
  const { riverZ,index } = plan;
  const type = plan.appearanceAt?.(x,z,n) ?? plan.type;
  const Z = z - index * 60;
  const wave = Math.sin(2.7 * x + Z) * Math.cos(Z * 2.5 - x * 0.74),
    moss = Math.cos(x * 1.55 - Z * 0.85) * Math.sin(x * 0.41 + Z * 0.79);
  const { d, w } = n,
    wet = plan.muddy(x, z, n),
    bank = riverZ !== null && Math.abs(z - riverZ) < plan.span / 2 + 1;
  color.set(moss > 0.3 ? 0x94ae4e : 0x84a449);
  if (Math.abs(x) > 8) color.lerp(new T.Color(0x456c42), Math.min(1, (Math.abs(x) - 8) / 4));
  if (d < (!plan.exploration && type === 'field' ? 0.76 : w) + 0.2 * wave) {
    color.set(d > w - 0.31 ? 0xb19a54 : 0xd6a46b);
    color.lerp(new T.Color(0x985c36), 0.75 * Math.max(0, 1 - Math.abs(d - 0.8) / 0.48));
    if (d < 0.32 && moss > 0.3) color.set(0xc5ae66);
  }
  if (
    (type === 'rocky' || type === 'stairs' || (type === 'fork' && n.b === 2)) &&
    Math.abs(z) < 23 &&
    d < 3.1
  )
    color.set(d > 1.93 ? 0x948874 : 0xc7ac89);
  if (wet) color.set(Math.abs(d - 0.8) < 0.32 ? 0x573c31 : 0x886044);
  if (type === 'bog' && d < 5.6 && Math.abs(z) < 14)
    color.set(wet ? (moss > 0 ? 0x46472b : 0x655b36) : 0x7d9839);
  if (type === 'haul' && wet) color.set(d > 0.55 && d < 1.31 ? 0x442f25 : 0x835131);
  if (type === 'wash' && d < 2.5) {
    const a = n.dx * (0.6 + 0.26 * Math.sin(plan.phase));
    color.multiplyScalar(
      1 -
        0.48 * Math.exp(-Math.min((z - 6 - a) ** 2, (z + 10 + a) ** 2)) -
        0.24 * Math.exp(-((d - 1.46) ** 2) / 0.14),
    );
  }
  if (type === 'rocky' && d < 2.6) color.multiplyScalar(0.87 + wave * 0.21);
  if (bank) color.set(h < 0.32 ? 0x5daca1 : 0xc9b386);
  return color.multiplyScalar(0.95 + 0.12 * wave + 0.12 * moss);
}

export function decorate(group, plan) {
  const sight = (group.userData.sight = []);
  const edge = (group.userData.edge = foothills(plan.index,plan.width,plan.width ? plan.heightAt : undefined));
  edge.visible = false;
  if(plan.winter){
    const c=edge.geometry.attributes.color;
    for(let i=0;i<c.count;i++)c.setXYZ(i,.19,.32,.43);
  }
  group.add(edge);
  const rand = mulberry32(plan.seed ^ Math.imul(plan.index, 51947)),
    batches = new Map();
  const mat = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.92 });
  const geo = {
    b: new T.DodecahedronGeometry(1),
    r: new T.IcosahedronGeometry(1),
    p: new T.CylinderGeometry(0.1, 1, 1, 8),
    t: new T.CylinderGeometry(0.69, 1, 1, 7),
    f: new T.BoxGeometry(),
    g: new T.ConeGeometry(1, 1, 4),
  };
  function put(k, c, x, y, z, w, h, l, rx = 0, rz = 0, ry = rand() * 6.28, isTree = false) {
    if(plan.winter && !isTree){
      if(k==='g'){c=0x9e9482;h*=.7;}
      if(k==='r')c=w>.24?0x687889:0xbdcede;
      if(k==='b')c=0xd6e6ef;
    }
    if (k === 'r' && w > 1) sight.push({ x, y, z, r: Math.max(w, h, l) * 0.92 + 0.19 });
    const kind = isTree ? `tree:${k}` : k;
    const batch = plan.width && k!=='f' ? `${kind}@${Math.floor((x+25)/50)}` : kind;
    if (!batches.has(batch)) batches.set(batch, []);
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, l);
    dummy.rotation.set(rx, ry, rz, 'YXZ');
    dummy.updateMatrix();
    batches.get(batch).push([dummy.matrix.clone(), c]);
  }
  const putTree = (...args) => {
    while (args.length < 11) args.push(undefined);
    return put(...args, true);
  };
  const { heightAt: H, trees, riverZ, routeAtZ: path, type } = plan;
  function tree(x, y, z, h, r, i) {
    sight.push({ x, y, z, height: h * 0.66, r: r + 0.21 });
    const kind = i % (plan.winter?3:6);
    const pine = kind < 3,
      base = pine ? [0x185846, 0x2c6650, 0x376646][kind] : [0x618636, 0x88a43b, 0xcb9033][kind - 3];
    const bark = kind === 4 ? 0xe2d7ad : 0x714328;
    putTree('t', bark, x, y + h * 0.31, z, r, h * 0.69, r);
    for (let d = -1; d <= 1; d += 2)
      putTree('t', bark, x + d * r, y + 0.14, z, r * 0.45, 0.67, r * 0.48, 0, d * 0.89, 0);
    if (pine) {
      for (let j = 0; j < 4; j++) {
        let size = (1.02 - j * 0.17) * h * (kind === 1 ? 0.31 : 0.247);
        putTree(
          'p',
          new T.Color(base).multiplyScalar(0.78 + 0.27 * j),
          x + 0.09 * rand(),
          y + h * (0.414 + 0.15 * j),
          z,
          size,
          h * 0.397,
          size,
          0.045,
          rand() * 0.12,
        );
        if(plan.winter) putTree('p',j%2?0xe8f4ff:0xcee2f5,x,y+h*(.485+.15*j),z,
          size*.95,h*.33,size*.95,.015,0,.1*j);
      }
    } else {
      for (let j = 0; j < 5; j++) {
        const a = j * 1.65,
          w = h * (kind === 4 ? 0.167 : 0.228);
        putTree(
          'b',
          new T.Color(base).multiplyScalar(0.8 + j * 0.123),
          x + (j === 4 ? 0 : Math.cos(a) * w * 0.76),
          y + h * (0.55 + j * 0.065),
          z + (j === 4 ? 0 : Math.sin(a) * w * 0.76),
          w,
          w * (kind === 4 ? 1.63 : 1.12),
          w,
          rand(),
          0.1,
        );
      }
    }
  }
  trees.forEach(({ x, z, radius, height }, i) => tree(x, H(x, z), z, height * (plan.winter?.98:.72), radius, i));
  for (const side of [-1, 1]) {
    for (let j = 0; j < 20; j++) {
      if(plan.winter && j%2)continue;
      const margin=(plan.width ?? 50)/2-25;
      const z = j * 3 - 29,
        x = side * (margin + 26 + rand() * 2);
      put('r', j % 3 ? 0x707765 : 0x99927e, x, (plan.width ? H(x,z) : 0)+1.4, z, 3.1, 3.6 + rand() * 2, 3.6, 0.14);
      tree(x, (plan.width ? H(x,z) : 0)+3.3, z, 5 + rand() * 5, 0.31, j);
      put('b', 0x496b47, side * (margin+33), plan.width ? H(x,z)+1 : 1, z, 8, 6, 7);
    }
    for (let j = 0; j < 9; j++) {
      const x = side * ((plan.width ?? 50)/2 - 3 + rand() * 2),
        z = rand() * 56 - 28;
      put('r', j % 2 ? 0x868477 : 0x666e64, x, H(x, z), z, 1.14, 1.24 + rand(), 1.58, 0.12);
    }
  }
  if(plan.winter) {
    // Flexible guide poles are deliberately non-solid. Mark the outer edges of forks.
    for(let z=25;z>-30;z-=10){
      const s=plan.stageAt(z), x=path(z);
      const split=s.fork?plan.alternateAtZ(z)-x:0;
      for(const side of [-1,1]){
        const xx=x+side*2.85+(side*split>0?split:0), y=H(xx,z);
        put('t',0x444655,xx,y+.55,z,.048,1.35,.048);
        put('t',0xff5124,xx,y+1.23,z,.064,.47,.064);
        put('t',0xfff3cf,xx,y+1.32,z,.069,.11,.069);
      }
    }
  }
  if(!plan.winter && plan.technicalWet)for(const [a,b,c,d] of plan.waterBounds){
    for(let i=0;i<44;i++){
      const x=a+rand()*(b-a),z=c+rand()*(d-c);
      if(Math.abs(z)>30||plan.stageAt(z).type!=='bog'&&plan.stageAt(z).type!=='peat')continue;
      const h=H(x,z),w=plan.technicalWaterAt(x,z,h);
      if(w&&w.depth>.15)put('b',0x839839,x,w.level+.009,z,.13,.012,.09);
      else if(plan.near(x,z).d>1.3)put('g',0x819336,x,h+.19,z,.045,.58,.06,0,.19);
    }
  }
  if (type === 'bog' && plan.pools.length) {
    const a = plan.pools[0];
    for (let i = 0; i < 380; i++) {
      const angle = rand() * 6.283,
        r = rand() ** 0.36;
      const x = a.x + r * a.rx * Math.sin(angle),
        z = a.z + r * a.rz * Math.cos(angle),
        y = H(x, z);
      if (r > 0.8 || y > a.y) {
        const h = 0.55 + rand() * 0.78;
        put('g', i % 2 ? 0x65772c : 0x889533, x, y + h * 0.45, z, 0.074, h, 0.058, 0, 0.17);
        if (i % 4 === 0) put('t', 0x66371c, x, y + h * 0.93, z, 0.034, 0.22, 0.034);
      } else if (Math.sin(x + z) > 0.12)
        put('b', i % 2 ? 0x93af39 : 0xacc94a, x, a.y + 0.018, z, 0.19, 0.018, 0.13);
    }
  }
  for (let i = 0; i < (plan.winter ? 220 : plan.geography ? 1080 : type === 'field' ? 1550 : 480); i++) {
    const x = (rand()-.5) * (plan.width && i%3 ? plan.width-4 : 40),
      z = rand() * 59.8 - 29.9,
      y = H(x, z);
    if (plan.geography && rand() < .58*plan.geography(x,z,2)) continue;
    if (plan.riverAt?.(x,z,y) || plan.technicalWet&&plan.technicalWaterAt(x,z,y)) continue;
    const d = plan.near(x, z).d;
    if (riverZ !== null && Math.abs(z - riverZ) < plan.span / 2 + 1) continue;
    if (d < (plan.exploration ? plan.near(x,z).w : type === 'field' ? 0.78 : 2.2) || i % 6 === 0) {
      const a = (0.025 + rand() * 0.099) * (type === 'rocky' ? 1.7 : 1);
      put('r', i % 3 ? 0x9f815d : 0xf0cb92, x, y + 0.01, z, a, a * 0.42, a * 0.76);
    } else if (i % 4 === 0) {
      for (let j = 0; j < 4; j++) {
        const w = 0.22 + rand() * 0.44,
          xx = x + rand() - 0.5,
          zz = z + rand() - 0.5;
        put('b', [0x487832, 0x749633, 0x538539, 0x94aa36][j], xx, H(xx, zz) + 0.09, zz, w, w * 0.78, w);
      }
    } else {
      for (let j = -2; j <= 2; j++) {
        const xx = x + 0.085 * j,
          zz = z + rand() * 0.25,
          h = type === 'field' ? 0.2 + rand() * 0.78 : 0.13 + rand() * 0.28;
        put('g', j % 2 ? 0x618627 : 0xa4bd3a, xx, H(xx, zz) + h * 0.36, zz, 0.066, h, 0.049, 0, -0.22 * j, 0);
        if (i % 7 === 0)
          put('r', i % 3 ? 0xffdc63 : 0xfff6d6, xx, H(xx, zz) + h * 0.84, zz, 0.066, 0.055, 0.07);
      }
    }
  }
  for (const t of trees.slice(0, 5)) {
    const x = t.x * 0.91,
      z = t.z + 0.5,
      y = H(x, z);
    putTree('t', 0x845335, x, y + 0.23, z, 0.26, 0.56, 0.26);
    putTree('t', 0xe3b572, x, y + 0.52, z, 0.174, 0.016, 0.174);
    for (let j = 0; j < 3; j++)
      putTree('t', 0x69402a, x + 0.29 * j, y + 0.08, z - 0.36, 0.039, 0.78, 0.037, 1.44);
  }
  geo.log = new T.CylinderGeometry(1, 1, 1, 10);
  for (const { x, y, z, r, length, angle } of plan.logs) {
    if(plan.technicalPlus)for(const side of [-1,1])
      put('log',0x57452e,x+.36*length*Math.cos(angle),y+r*.6,z-.36*length*Math.sin(angle)+side*.13,.032,.48,.032,0,Math.PI/2,angle+side*.78);
    put('log', 0x76472c, x, y, z, r, length, r, 0, Math.PI / 2, angle);
    for (const d of [-1, 1])
      put(
        'log',
        0xe2ac6c,
        x + ((d * length) / 2) * Math.cos(angle),
        y,
        z - ((d * length) / 2) * Math.sin(angle),
        r * 0.82,
        0.014,
        r * 0.82,
        0,
        Math.PI / 2,
        angle,
      );
  }
  if (type === 'rocky')
    for (let j = 0; j < 240; j++) {
      const z = rand() * 39 - 19.5,
        x = path(z) + rand() * 4.5 - 2.25,
        r = 0.055 + rand() * 0.102;
      put('r', j % 2 ? 0x716859 : 0x958978, x, H(x, z) - 0.01, z, r, r * 0.52, r * 1.25, 0.31);
    }
  if (riverZ !== null)
    for (let i = 0; i < 190; i++)
      put(
        'f',
        i % 3 ? 0x72dacc : 0xd1fff1,
        rand() * 42 - 21,
        0.36,
        riverZ + (rand() - 0.5) * plan.span,
        0.14 + rand() * 0.74,
        0.012,
        0.05,
        0,
        0,
        0,
      );
  if (plan.riverAt) for (let i=0;i<210;i++) {
    const x=(rand()-.5)*plan.width,z=(rand()-.5)*59.8;
    if(plan.riverAt(x,z) && plan.heightAt(x,z)<plan.waterLevel-.13)
      put('f',i%3 ? 0x72dacc : 0xd1fff1,x,plan.waterLevel+.02,z,.14+rand()*.74,.012,.05,0,0,0);
  }
  const meshes = [];
  const treeMat = new T.MeshStandardMaterial({
    flatShading: true,
    roughness: 0.92,
  });
  group.userData.bands=[];
  for (const [batch, list] of batches) {
    const [k,band]=batch.split('@');
    const isTree = k.startsWith('tree:');
    const m = new T.InstancedMesh(geo[isTree ? k.slice(5) : k], isTree ? treeMat : mat, list.length);
    list.forEach(([matrix, c], i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, color.set(c));
    });
    if (k === 'f') {
      group.userData.foam = m;
      m.frustumCulled = false;
      m.material = mat.clone();
      const time = (m.material.userData.time = { value: 0 });
      m.material.onBeforeCompile = (shader) => {
        shader.uniforms.seconds = time;
        shader.uniforms.stream = { value: plan.flow ?? 1.5 };
        shader.vertexShader =
          'uniform float seconds,stream;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
          #include <project_vertex>
          float sx=instanceMatrix[3].x;
          float shift=${plan.riverAt ? 'sin(sx+stream*seconds)*.34' : 'mod(sx+21.+stream*seconds,42.)-21.-sx'};
          mvPosition.xyz+=mat3(modelViewMatrix)*vec3(shift,0.,0.);
          gl_Position=projectionMatrix*mvPosition;`,
          );
      };
    }
    if (k === 'g') {
      m.material = group.userData.grass?.material ?? mat.clone();
      group.userData.grass = m;
      const car = (group.userData.car ??= { value: new T.Vector3() });
      m.material.onBeforeCompile = (shader) => {
        shader.uniforms.car = car;
        shader.vertexShader = 'uniform vec3 car;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec3 center=(modelMatrix*instanceMatrix[3]).xyz;
          float bend=smoothstep(.72,1.52,distance(center.xz,car.xz));
          transformed.y=(transformed.y+.4)*(.16+.84*bend)-.4;
          transformed *= smoothstep(.54,1.04,distance(center,cameraPosition));
        `,
        );
      };
    }
    if (band!==undefined) group.userData.bands.push({mesh:m,x:Number(band)*50,grass:k==='g'});
    m.castShadow = k !== 'g';
    m.receiveShadow = true;
    m.userData.isTree = isTree;
    group.add(m);
    meshes.push(m);
  }
  group.userData.foliage = meshes;
  group.userData.trees = meshes.filter((mesh) => mesh.userData.isTree);
  group.userData.mat = mat;
  group.userData.treeMat = treeMat;
}
