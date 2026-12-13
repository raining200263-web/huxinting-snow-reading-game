import * as THREE from './vendor/three.module.js';

// Original wardrobe and removable props, authored entirely from local geometry.
// Metres; front is +Z. Every removable item has its own unchanged transform root.
const cache = new Map();
const sphere = new THREE.SphereGeometry(1, 16, 12);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
const cube = new THREE.BoxGeometry(1, 1, 1);
const metalColor = '#766d50';
function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: .88, metalness: 0, ...extra }));
  return cache.get(key);
}
function g(parent, p = [0, 0, 0]) { const item = new THREE.Group(); item.position.set(...p); parent.add(item); return item; }
function m(parent, geo, material, p = [0, 0, 0], scale = [1, 1, 1]) {
  const item = new THREE.Mesh(geo, typeof material === 'string' ? mat(material) : material);
  item.position.set(...p); item.scale.set(...scale); item.castShadow = true; item.receiveShadow = true; parent.add(item); return item;
}
function b(parent, material, p, size) { return m(parent, cube, material, p, size); }
function ell(parent, material, p, size) { return m(parent, sphere, material, p, size); }
function pipeGeometry(points, radius, segments = 16, sides = 6) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, radius, sides, false);
}
function pipe(parent, points, material, radius = .015) { return m(parent, pipeGeometry(points, radius), material); }
function merge(geometries) {
  const positions = [], normals = [];
  for (const source of geometries) {
    const geo = source.index ? source.toNonIndexed() : source;
    positions.push(...geo.attributes.position.array);
    normals.push(...geo.attributes.normal.array);
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return result;
}
function transformed(geo, position, scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));
  return geo.clone().applyMatrix4(matrix);
}
function woodTexture() {
  const size = 128, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const grain = Math.sin(x * .46 + Math.sin(y * .045) * 1.4 + Math.sin(y * .11) * .21) * 5;
    const fibres = Math.sin(x * 2.4 + Math.sin(y * .017) * .9) * 2.7;
    const fleck = Math.sin(x * 41.7 + y * 77.13) * 1.8;
    const value = 186 + grain + fibres + fleck, i = (y * size + x) * 4;
    data[i] = value; data[i + 1] = value * .82; data[i + 2] = value * .59; data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.needsUpdate = true; return texture;
}
let wood;
function woodMaterials() {
  if (!wood) {
    const texture = woodTexture();
    wood = {
      frame: new THREE.MeshStandardMaterial({ color: '#8c795e', map: texture, roughness: .93 }),
      panel: new THREE.MeshStandardMaterial({ color: '#ccbc99', map: texture, roughness: .95 }),
      inner: new THREE.MeshStandardMaterial({ color: '#a79475', map: texture, roughness: .96 }),
      edge: mat('#71644f'),
    };
  }
  return wood;
}
function ring(parent, radius, tube, material, p, rotate = [0, 0, 0]) {
  const item = m(parent, new THREE.TorusGeometry(radius, tube, 6, 24), material, p); item.rotation.set(...rotate); return item;
}
function cloth(rings, segments = 32) {
  const vertices = [], indices = [];
  for (const [height, width, depth] of rings) for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2;
    const fold = 1 + Math.cos(a * 10) * .018;
    vertices.push(Math.cos(a) * width * fold, height, Math.sin(a) * depth * fold);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < segments; i++) {
    const a = j * (segments + 1) + i, next = a + segments + 1;
    indices.push(a, next, a + 1, a + 1, next, next + 1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geo.setIndex(indices); geo.computeVertexNormals(); return geo;
}
function ribbon(parent, points, color, z = .18) {
  const shape = new THREE.Shape(); points.forEach((p, i) => i ? shape.lineTo(...p) : shape.moveTo(...p)); shape.closePath();
  return m(parent, new THREE.ShapeGeometry(shape), mat(color, { side: THREE.DoubleSide }), [0, 0, z]);
}
function makeCoat(parent) {
  const coat = g(parent, [-1.3, 2.4, .22]); coat.name = '毳衣';
  const base = mat('#7d9188', { side: THREE.DoubleSide });
  const trim = mat('#d8d9c9', { side: THREE.DoubleSide });
  const dark = '#435c54';
  m(coat, cloth([[-.88, .49, .17], [-.79, .50, .18], [-.35, .45, .19], [.25, .41, .18], [.52, .43, .15], [.67, .16, .10]]), base);
  // Tapered, hollow sleeves extend to the sides. There is no body, head, or hand.
  for (const side of [-1, 1]) {
    const sleeve = g(coat, [side * .38, .40, 0]); sleeve.rotation.z = side * .95;
    m(sleeve, cloth([[-.79, .215, .17], [-.71, .22, .18], [-.28, .18, .15], [0, .15, .12]], 24), base);
    m(sleeve, cloth([[-.80, .218, .173], [-.73, .224, .184]], 24), trim);
    m(sleeve, cloth([[-.803, .182, .143], [-.775, .184, .145]], 24), mat(dark, { side: THREE.DoubleSide }));
  }
  ribbon(coat, [[-.29, .56], [-.16, .64], [.28, .10], [.19, -.02]], '#d4d8c9', .187);
  ribbon(coat, [[.27, .57], [.15, .64], [-.24, -.01], [-.36, .07]], '#465e55', .195);
  ribbon(coat, [[.235, .565], [.17, .60], [-.245, .035], [-.29, .065]], '#d4d8c9', .202);
  m(coat, cloth([[-.88, .497, .177], [-.81, .503, .184]], 32), mat(dark, { side: THREE.DoubleSide }));
  // Feather barbs are merged into two meshes, keeping material draw calls low.
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, -.065); featherShape.quadraticCurveTo(-.05, -.015, -.035, .03); featherShape.quadraticCurveTo(-.015, .07, 0, .075); featherShape.quadraticCurveTo(.045, .03, 0, -.065);
  const feather = new THREE.ShapeGeometry(featherShape), featherGeos = [[], []];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 5; col++) {
    const x = (col - 2) * .16 + (row % 2) * .035, y = -.70 + row * .19;
    if (y > .1 && Math.abs(x) < .18) continue;
    featherGeos[(row + col) % 2].push(transformed(feather, [x, y, .195 - Math.abs(x) * .035], [.65, .8, 1], [0, 0, -.22 + col * .12]));
  }
  m(coat, merge(featherGeos[0]), mat('#b1beb0', { side: THREE.DoubleSide }));
  m(coat, merge(featherGeos[1]), mat('#647f72', { side: THREE.DoubleSide }));
  const fluffy = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 9 * Math.PI;
    fluffy.push(transformed(sphere, [Math.cos(a) * .24, .52 + Math.sin(a) * .12, .08], [.075, .06, .06]));
  }
  m(coat, merge(fluffy), trim);
  pipe(coat, [[-.32, -.07, .20], [0, -.13, .22], [.28, -.06, .20]], dark, .018);
  pipe(coat, [[.14, -.10, .22], [.20, -.32, .23], [.17, -.43, .22]], dark, .012);
  coat.userData.label = '毳衣';
  return coat;
}
function makeBrazier(parent) {
  const fire = g(parent, [1.3, .8, .14]); fire.name = '爐火';
  const bronze = mat('#7c8069', { metalness: .37, roughness: .70 });
  const rim = mat('#a2a184', { metalness: .40, roughness: .62 });
  const points = [[0, -.34], [.19, -.34], [.25, -.29], [.33, -.22], [.40, -.08], [.43, .13], [.44, .17], [.39, .17], [.37, .10], [.32, -.15]].map(p => new THREE.Vector2(...p));
  m(fire, new THREE.LatheGeometry(points, 36), bronze);
  ring(fire, .425, .025, rim, [0, .15, 0], [Math.PI / 2, 0, 0]);
  ring(fire, .215, .022, rim, [0, -.31, 0], [Math.PI / 2, 0, 0]);
  const footGeos = [], ventGeos = [], coalGeos = [];
  for (let i = 0; i < 3; i++) {
    const angle = i / 3 * Math.PI * 2;
    footGeos.push(transformed(sphere, [Math.cos(angle) * .225, -.37, Math.sin(angle) * .225], [.08, .05, .065], [0, -angle, 0]));
  }
  m(fire, merge(footGeos), bronze);
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    ventGeos.push(transformed(sphere, [Math.cos(angle) * .386, -.045, Math.sin(angle) * .386], [.018, .07, .010], [0, Math.PI / 2 - angle, 0]));
  }
  m(fire, merge(ventGeos), '#3d493d');
  m(fire, cylinder, '#343b31', [0, .105, 0], [.36, .018, .36]);
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.39996, radius = Math.sqrt(i / 11) * .27;
    coalGeos.push(transformed(new THREE.DodecahedronGeometry(1, 0), [Math.cos(angle) * radius, .13 + (i % 3) * .014, Math.sin(angle) * radius], [.075, .045, .065], [i * .3, angle, .1]));
  }
  const coalMaterial = mat('#343c32', { emissive: '#b85220', emissiveIntensity: 0 });
  const coals = m(fire, merge(coalGeos), coalMaterial);
  // A raised bail handle makes the portable stove immediately recognizable.
  pipe(fire, [[-.42, .015, 0], [-.45, .35, 0], [-.32, .64, 0], [0, .76, 0], [.32, .64, 0], [.45, .35, 0], [.42, .015, 0]], bronze, .032);
  pipe(fire, [[-.17, .71, 0], [0, .76, 0], [.17, .71, 0]], '#aa9e7d', .041);
  for (const side of [-1, 1]) {
    ell(fire, rim, [side * .426, .015, 0], [.035, .05, .05]);
    ring(fire, .052, .012, bronze, [side * .43, .02, .01], [0, Math.PI / 2, 0]);
  }
  fire.userData.label = '爐火'; fire.userData.coals = coals;
  return fire;
}
function makeFan(parent) {
  const fan = g(parent, [1.4, 2.6, .29]); fan.name = '摺扇';
  const vertices = [], indices = [], spokes = [];
  const n = 12, start = Math.PI * .11, end = Math.PI * .89, originY = -.38;
  for (let i = 0; i <= n; i++) {
    const a = start + (end - start) * i / n, z = (i % 2 ? .028 : -.028);
    vertices.push(Math.cos(a) * .18, originY + Math.sin(a) * .18, z);
    vertices.push(Math.cos(a) * .87, originY + Math.sin(a) * .87, z);
    if (i < n) { const at = i * 2; indices.push(at, at + 1, at + 3, at, at + 3, at + 2); }
    spokes.push(pipeGeometry([[0, originY - .07, -.035], [Math.cos(a) * .4, originY + Math.sin(a) * .4, -.035], [Math.cos(a) * .90, originY + Math.sin(a) * .90, -.035]], .009, 4, 5));
  }
  const paper = new THREE.BufferGeometry(); paper.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); paper.setIndex(indices); paper.computeVertexNormals();
  m(fan, paper, mat('#e4dfc9', { side: THREE.DoubleSide }));
  m(fan, merge(spokes), '#8e795a');
  ell(fan, '#9b8464', [0, -.43, 0], [.035, .12, .033]);
  ring(fan, .025, .009, metalColor, [0, -.51, .01]);
  pipe(fan, [[0, -.53, .01], [.025, -.63, .02], [.008, -.71, .02]], '#849284', .008);
  ell(fan, '#89978a', [.008, -.72, .02], [.025, .07, .015]);
  // A restrained original ink branch painted in shallow relief on the paper.
  const ink = [];
  ink.push(pipeGeometry([[-.46, -.01, .045], [-.20, .06, .045], [.06, .18, .045], [.32, .35, .045]], .009, 10, 5));
  ink.push(pipeGeometry([[-.16, .08, .048], [-.20, .26, .048], [-.13, .38, .048]], .007, 7, 5));
  for (let i = 0; i < 7; i++) {
    const x = -.2 + i * .065, y = .1 + i * .037;
    ink.push(transformed(sphere, [x, y + (i % 2 ? .09 : -.035), .05], [.06, .012, .005], [0, 0, i % 2 ? .8 : -.7]));
  }
  m(fan, merge(ink), '#697e72');
  fan.userData.label = '摺扇'; return fan;
}
function makeDoor(root, side, wood) {
  const hinge = g(root, [side * 2.8, 0, .7]); hinge.name = side < 0 ? '左櫃門' : '右櫃門';
  const inward = -side, center = inward * 1.36;
  b(hinge, wood.panel, [center, 2.22, 0], [2.66, 3.65, .13]);
  for (const x of [inward * .10, inward * 2.62]) b(hinge, wood.frame, [x, 2.22, .075], [.15, 3.66, .11]);
  for (const y of [.44, 1.46, 3.99]) b(hinge, wood.frame, [center, y, .076], [2.64, .14, .11]);
  // Recessed panels, framed with slim raised mortise-like mouldings.
  for (const [y, h] of [[.96, .79], [2.72, 2.23]]) {
    b(hinge, wood.inner, [center, y, .075], [2.30, h, .025]);
    for (const x of [center - 1.13, center + 1.13]) b(hinge, wood.frame, [x, y, .103], [.045, h, .025]);
    for (const railY of [y - h / 2, y + h / 2]) b(hinge, wood.frame, [center, railY, .103], [2.30, .045, .025]);
  }
  const brass = mat(metalColor, { metalness: .48, roughness: .69 });
  const handleX = inward * 2.39;
  const plate = b(hinge, brass, [handleX, 2.14, .13], [.15, .28, .035]);
  ell(hinge, brass, [handleX, 2.18, .17], [.047, .047, .035]);
  ring(hinge, .09, .015, brass, [handleX, 2.07, .19]);
  for (const y of [.92, 3.42]) {
    b(hinge, brass, [inward * .14, y, .13], [.25, .10, .025]);
    for (const offset of [-.07, .07]) ell(hinge, '#b3a27f', [inward * .14 + offset, y, .15], [.014, .014, .009]);
  }
  // Fine corner motifs read as crafted wood rather than large plain boxes.
  const lineVertices = [];
  for (const x of [center - .94, center + .94]) for (const y of [1.78, 3.64]) {
    const dx = x < center ? .16 : -.16, dy = y < 2.5 ? .16 : -.16;
    lineVertices.push(x, y + dy, .125, x, y, .125, x, y, .125, x + dx, y, .125);
  }
  const engraving = new THREE.BufferGeometry(); engraving.setAttribute('position', new THREE.Float32BufferAttribute(lineVertices, 3));
  hinge.add(new THREE.LineSegments(engraving, new THREE.LineBasicMaterial({ color: '#8d795a', transparent: true, opacity: .7 })));
  return hinge;
}

export function createWardrobe() {
  const root = new THREE.Group(); root.name = '雪夜行裝衣櫃';
  const wood = woodMaterials();
  // Outer posts and cornice define a 5.6 m wide, 4.3 m tall freestanding cabinet.
  b(root, wood.inner, [0, 2.22, -.46], [5.35, 3.84, .10]);
  b(root, wood.frame, [-2.69, 2.19, .075], [.20, 3.95, 1.08]);
  b(root, wood.frame, [2.69, 2.19, .075], [.20, 3.95, 1.08]);
  b(root, wood.panel, [0, .23, .08], [5.40, .20, 1.10]);
  b(root, wood.frame, [0, .10, .08], [5.55, .16, 1.15]);
  b(root, wood.frame, [0, 4.12, .08], [5.55, .18, 1.15]);
  b(root, wood.panel, [0, 4.24, .08], [5.60, .12, 1.19]);
  for (const x of [-2.49, 2.49]) b(root, wood.frame, [x, .08, .22], [.33, .16, .65]);
  // Visible inner joinery and a separate right-hand utensil compartment.
  b(root, wood.frame, [.12, 2.22, .02], [.11, 3.73, .93]);
  b(root, wood.panel, [1.40, 1.71, .025], [2.47, .10, .94]);
  b(root, wood.edge, [1.40, 1.66, .51], [2.47, .075, .04]);
  for (const x of [-2.48, -.02, .24, 2.48]) b(root, wood.edge, [x, 2.20, -.37], [.035, 3.6, .07]);
  // Hanging rod and empty wooden hanger remain inside when the coat is taken.
  const rod = m(root, cylinder, '#82755e', [-1.25, 3.65, .15], [.035, 2.45, .035]); rod.rotation.z = Math.PI / 2;
  for (const x of [-2.46, -.04]) ell(root, metalColor, [x, 3.65, .15], [.055, .075, .055]);
  pipe(root, [[-1.30, 3.23, .15], [-1.30, 3.46, .15], [-1.20, 3.52, .15], [-1.18, 3.63, .15], [-1.26, 3.70, .15], [-1.34, 3.65, .15]], metalColor, .015);
  pipe(root, [[-1.30, 3.27, .16], [-1.91, 2.98, .16], [-1.30, 3.02, .16], [-.69, 2.98, .16], [-1.30, 3.27, .16]], '#a38e6c', .026);
  // Peg under the fan and a small woven pad under the portable stove.
  const peg = m(root, cylinder, metalColor, [1.40, 2.35, -.07], [.025, .42, .025]); peg.rotation.x = Math.PI / 2;
  b(root, '#9f997e', [1.30, .35, .24], [1.12, .035, .70]);
  const weaveVertices = [];
  for (let x = .79; x <= 1.82; x += .08) weaveVertices.push(x, .371, -.07, x, .371, .56);
  for (let z = -.07; z <= .56; z += .07) weaveVertices.push(.79, .372, z, 1.82, .372, z);
  const weave = new THREE.BufferGeometry(); weave.setAttribute('position', new THREE.Float32BufferAttribute(weaveVertices, 3));
  root.add(new THREE.LineSegments(weave, new THREE.LineBasicMaterial({ color: '#6f745d', transparent: true, opacity: .45 })));
  const coat = makeCoat(root), fire = makeBrazier(root), fan = makeFan(root);
  const leftHinge = makeDoor(root, -1, wood), rightHinge = makeDoor(root, 1, wood);
  root.userData = {
    doors: [leftHinge, rightHinge],
    items: { coat, fire, fan },
    focus: {
      coat: new THREE.Vector3(-1.3, 2.4, .22),
      fire: new THREE.Vector3(1.3, .8, .14),
      fan: new THREE.Vector3(1.4, 2.6, .29),
    },
  };
  return root;
}
