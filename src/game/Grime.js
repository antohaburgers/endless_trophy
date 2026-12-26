// One uniform per vehicle. The mask stays in mesh space while wheels rotate.
const dirt = { jimny: { value: 0 }, lc: { value: 0 }, hilux: { value: 0 } };
export function wash(id) {
  dirt[id].value = 0;
}
export function collect(v, dt) {
  const u = dirt[v.P.id];
  for (const w of v.wheels) {
    if (!w.contact) continue;
    const speed = Math.abs(v.speed);
    if (w.surf?.mud)
      u.value = Math.min(
        1,
        u.value +
          dt *
            Math.min(0.12, (w.sink || 0) * 0.32 + 0.008 * Math.abs(w.slipVel || 0)) *
            (1 - Math.exp(-speed - Math.abs(w.slipVel || 0))),
      );
    else if (w.surf?.name === 'Water') u.value = Math.max(0, u.value - dt * 0.032 * Math.min(3, speed));
  }
}
export function coat(model, id,lights=null) {
  const materials = new Set();
  model.root.traverse((o) => {
    if (!o.isMesh || !o.material?.vertexColors || materials.has(o.material)) return;
    materials.add(o.material);
    const prior = o.material.onBeforeCompile;
    const key = prior.toString();
    o.material.customProgramCacheKey = () => key + (lights?'-polar-grime':'-grime');
    o.material.onBeforeCompile = (shader) => {
      prior.call(o.material, shader);
      shader.uniforms.grime = dirt[id];
      if(lights){
        shader.uniforms.braking=lights.braking;
        shader.uniforms.beams=lights.beams;
        shader.fragmentShader='uniform float braking,beams;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(localMud.z>1.45 && abs(localMud.x)>.56 && vColor.r>.51 && vColor.g<.07 && vColor.b<.04)
            outgoingLight += vec3(1.,.017,.003)*(.08+.45*beams+braking*2.);
          if(localMud.z< -1.53 && vColor.r>.98 && vColor.g>.75 && vColor.b<.65)
            outgoingLight += vec3(2.,1.62,.98)*beams;
          #include <opaque_fragment>`);
      }
      shader.vertexShader =
        'varying vec3 localMud;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalMud=position;');
      shader.fragmentShader =
        'varying vec3 localMud; uniform float grime;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 float splash=fract(sin(dot(floor(localMud*28.),vec3(3.47,12.76,33.73)))*731.6);
 float coverage=1.-smoothstep(.72,1.35,localMud.y-.28*splash);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.132,.076,.039)*(.65+.65*splash),coverage*grime*(.55+.41*splash));`,
        );
    };
  });
}
