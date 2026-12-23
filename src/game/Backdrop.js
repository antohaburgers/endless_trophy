import * as T from 'three';
// Visual continuation of the valley only. Coordinates stay continuous across rebases.
export function foothills(index,width=50,heightAt) {
  const vertices = [],
    colors = [];
  function tri(a, b, c, color) {
    vertices.push(...a, ...b, ...c);
    const rgb = new T.Color(color);
    for (let i = 0; i < 3; i++) colors.push(rgb.r, rgb.g, rgb.b);
  }
  for (const s of [-1, 1]) {
    const point = (j, k) => {
      const z = j * 3 - 30,
        w = z - index * 60;
      return [
        s * ((width-50)/2+(heightAt ? [25,32,41,57] : [23,32,41,57])[k]),
        (heightAt?.(s*width/2,z) ?? 0) + [0, 4, 9, 13][k] + k * (Math.sin(w * 0.17 + s) + Math.sin(w * 0.32 + k)),
        z,
      ];
    };
    for (let j = 0; j < 20; j++) {
      for (let k = 0; k < 3; k++) {
        const a = point(j, k),
          b = point(j + 1, k),
          c = point(j, k + 1),
          d = point(j + 1, k + 1);
        tri(a, b, c, 0x49705a);
        tri(b, c, d, 0x567957);
      }
      const [x, y, z] = point(j, 1),
        h = 8 + 2.6 * Math.sin(z - index * 60 + s);
      const top = [x, y + h, z],
        a = [x - 2, y - 1, z - 2],
        b = [x + 2, y - 1, z],
        c = [x, y - 1, z + 2];
      tri(a, b, top, 0x295a4a);
      tri(b, c, top, 0x326552);
      tri(a, c, top, 0x224c40);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }));
}
export function skyDome() {
  const sky = new T.Mesh(
    new T.SphereGeometry(110, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
 void main(){
 vec3 d=normalize(v);
 float a=atan(d.x,d.z);
 vec3 haze=vec3(.46,.64,.65);
 vec3 sky=mix(vec3(.86,.87,.72),vec3(.19,.52,.79),smoothstep(.0,.6,d.y));
 float ridge=.11+.038*sin(6.*a)+.022*cos(13.*a)+.015*sin(23.*a)+.006*cos(47.*a);
 vec3 hills=mix(haze,vec3(.34,.52,.55),smoothstep(.025,.18,d.y));
 gl_FragColor=vec4(mix(hills,sky,smoothstep(ridge-.002,ridge+.002,d.y)),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  // Draw after the opaque terrain, before water and foliage.
  sky.renderOrder = 20;
  return sky;
}
