import * as THREE from './vendor/three.module.js';

// Original, locally constructed character assets. All coordinates are in metres.
// Characters face +Z. The root stays at ground level for every animated pose.
const materialCache = new Map();
const sphere = new THREE.SphereGeometry(1, 18, 14);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 14);
const box = new THREE.BoxGeometry(1, 1, 1);
function material(color, extra = {}) {
  const key = `${color}:${JSON.stringify(extra)}`;
  if (!materialCache.has(key)) materialCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: .92, metalness: 0, ...extra }));
  return materialCache.get(key);
}
function mesh(parent, geometry, color, position, scale = [1, 1, 1], extra) {
  const m = new THREE.Mesh(geometry, material(color, extra));
  m.position.set(...position); m.scale.set(...scale);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function ellipsoid(parent, color, p, s) { return mesh(parent, sphere, color, p, s); }
function block(parent, color, p, s) { return mesh(parent, box, color, p, s); }
function group(parent, p = [0, 0, 0]) { const g = new THREE.Group(); g.position.set(...p); parent.add(g); return g; }
function tube(parent, points, color, radius = .008) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return mesh(parent, new THREE.TubeGeometry(curve, 10, radius, 5, false), color, [0, 0, 0]);
}
function strip(parent, points, color) {
  const shape = new THREE.Shape(); points.forEach((p, i) => i ? shape.lineTo(...p) : shape.moveTo(...p)); shape.closePath();
  return mesh(parent, new THREE.ShapeGeometry(shape), color, [0, 0, 0], [1, 1, 1], { side: THREE.DoubleSide });
}
function clothGeometry(rings, folds = 0, segments = 28) {
  const positions = [], indices = [];
  for (const [y, rx, rz] of rings) {
    for (let j = 0; j <= segments; j++) {
      const angle = j / segments * Math.PI * 2;
      const wrinkle = 1 + Math.cos(angle * 10) * folds;
      positions.push(Math.cos(angle) * rx * wrinkle, y, Math.sin(angle) * rz * wrinkle);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geo.setIndex(indices); geo.computeVertexNormals(); return geo;
}
const robeGeometry = clothGeometry([[.05, .34, .24], [.12, .335, .24], [.35, .30, .205], [.58, .245, .17], [.76, .22, .155]], .025);
const torsoGeometry = clothGeometry([[0, .215, .15], [.20, .235, .16], [.40, .265, .16], [.46, .20, .13]], .009);
const sleeveGeometry = clothGeometry([[-.34, .145, .135], [-.31, .15, .14], [-.12, .13, .12], [0, .10, .10]], .015, 20);
const cuffGeometry = clothGeometry([[-.275, .145, .12], [-.255, .15, .125], [-.07, .12, .11], [0, .115, .105]], .018, 20);
const palettes = {
  zhang: { robe: '#7e918e', trim: '#344c4c', inner: '#e4e6d9', hair: '#252e30', skin: '#d6b497', hat: '#3c4d4c' },
  guestA: { robe: '#aaa591', trim: '#5e665a', inner: '#eee7d9', hair: '#343533', skin: '#d6b49a', hat: '#555d53' },
  guestB: { robe: '#73858c', trim: '#3d555e', inner: '#e8e4da', hair: '#333633', skin: '#c8a68c', hat: '#34494e' },
  boy: { robe: '#b49c82', trim: '#735e4b', inner: '#eee1cb', hair: '#323b36', skin: '#e0bca0', hat: '#665f4d' },
  boatman: { robe: '#7b8072', trim: '#464f46', inner: '#c9c6b0', hair: '#606158', skin: '#b99275', hat: '#8e866c' },
  liu: { robe: '#4c5a58', trim: '#2b3c3c', inner: '#e5e0d5', hair: '#b8bcb5', skin: '#d1af95', hat: '#727a73' },
};

/**
 * createActor(kind, { height?, scale?, seated?, robe?, trim? }) -> THREE.Group
 * userData.update(timeSeconds, pose, phase) performs deterministic pose animation.
 * phase 0..1 is the progress of a drink or bow action. For seated greetings set
 * actor.userData.seated=true (guests are seated by default). Ground-level roots
 * work for standing, seated, and crouching actors without position corrections.
 */
export function createActor(kind = 'zhang', options = {}) {
  const p = { ...(palettes[kind] || palettes.zhang), ...options };
  const root = new THREE.Group(); root.name = `character-${kind}`;
  const isBoy = kind === 'boy', isLiu = kind === 'liu', isBoatman = kind === 'boatman';
  const size = options.scale ?? ((options.height ?? (isBoy ? 1.28 : 1.82)) / 1.82);
  root.scale.setScalar(size);
  const legs = group(root), robe = group(root);
  const skirt = mesh(robe, robeGeometry, p.robe, [0, 0, 0], [1, 1, 1], { side: THREE.DoubleSide });
  const hem = mesh(robe, clothGeometry([[.045, .345, .245], [.085, .342, .244]], .025), p.trim, [0, 0, 0], [1, 1, 1], { side: THREE.DoubleSide });
  const feet = [], thighs = [], shins = [];
  [-1, 1].forEach(side => {
    const thigh = group(legs, [side * .13, .69, 0]); thighs.push(thigh);
    ellipsoid(thigh, isLiu ? '#363d3c' : p.trim, [0, -.17, 0], [.105, .23, .12]);
    const shin = group(thigh, [0, -.34, 0]); shins.push(shin);
    ellipsoid(shin, isLiu ? '#363d3c' : p.trim, [0, -.14, 0], [.085, .18, .09]);
    const foot = ellipsoid(shin, '#303b37', [0, -.29, .055], [.105, .065, .175]); feet.push(foot);
    ellipsoid(shin, '#c1bb9f', [0, -.282, .13], [.083, .025, .08]);
  });
  const body = group(root, [0, .73, 0]);
  mesh(body, torsoGeometry, p.robe, [0, 0, 0], [1, 1, 1], { side: THREE.DoubleSide });
  ellipsoid(body, p.inner, [0, .43, .005], [.113, .1, .10]);
  // A crossed collar and belt make the silhouette read as a person in clothing.
  const collar = group(body, [0, 0, .168]);
  strip(collar, [[-.18, .45], [-.10, .46], [.15, .15], [.11, .11]], p.inner);
  strip(collar, [[.17, .45], [.105, .46], [-.105, .12], [-.17, .16]], p.trim);
  strip(collar, [[.145, .435], [.115, .44], [-.12, .15], [-.14, .17]], p.inner);
  mesh(body, clothGeometry([[.035, .223, .158], [.105, .225, .16]], 0, 22), p.trim, [0, 0, 0]);
  block(body, '#a89970', [.025, .07, .164], [.075, .05, .018]);
  const sash = strip(body, [[.06, .05], [.115, .04], [.14, -.25], [.085, -.22]], p.trim); sash.position.z = .17;
  if (isLiu) {
    collar.visible = false; sash.visible = false;
    const shirt = strip(body, [[-.085, .44], [.085, .44], [.11, .08], [-.11, .08]], p.inner); shirt.position.z = .174;
    for (let y = .13; y < .42; y += .08) ellipsoid(body, '#b3afa4', [0, y, .185], [.012, .012, .006]);
    skirt.scale.y = .47; hem.visible = false;
  }
  if (kind === 'zhang') {
    const fur = group(body);
    const points = [[-.24, .40, .03], [-.22, .48, .08], [-.15, .50, .12], [0, .47, .13], [.15, .50, .12], [.22, .48, .08], [.24, .40, .03]];
    points.forEach((pos, i) => ellipsoid(fur, i % 2 ? '#d0d2c4' : '#e0e1d3', pos, [.085, .06, .07]));
  }
  const neck = mesh(body, cylinder, p.skin, [0, .50, 0], [.075, .12, .075]);
  const head = group(body, [0, .665, 0]);
  ellipsoid(head, p.skin, [0, .04, .012], [.213, .254, .19]);
  // Cheeks, ears, and an actual projecting nose retain a readable profile.
  ellipsoid(head, p.skin, [-.205, .045, .008], [.045, .072, .035]);
  ellipsoid(head, p.skin, [.205, .045, .008], [.045, .072, .035]);
  ellipsoid(head, '#bd927c', [-.217, .05, .034], [.018, .039, .012]);
  ellipsoid(head, '#bd927c', [.217, .05, .034], [.018, .039, .012]);
  ellipsoid(head, p.skin, [0, .025, .192], [.036, .057, .05]);
  const eyes = [], brows = [];
  [-1, 1].forEach(side => {
    const eye = group(head, [side * .081, .073, .177]); eyes.push(eye);
    ellipsoid(eye, '#f1ede0', [0, 0, 0], [.041, .028, .012]);
    ellipsoid(eye, '#2c3530', [0, .001, .011], [.021, .025, .009]);
    ellipsoid(eye, '#f9f8e9', [-.006, .009, .019], [.006, .006, .003]);
    brows.push(tube(head, [[side * .045, .129, .173], [side * .08, .137, .181], [side * .119, .125, .16]], p.hair, .011));
  });
  const mouth = tube(head, [[-.042, -.065, .179], [0, -.076, .190], [.042, -.065, .179]], '#875c4d', .008);
  const surprisedMouth=ellipsoid(head,'#694b40',[0,-.064,.191],[.026,.038,.01]);surprisedMouth.visible=false;
  const happyMouth=tube(head,[[-.06,-.049,.182],[0,-.089,.197],[.06,-.049,.182]],'#875c4d',.012);happyMouth.visible=false;
  ellipsoid(head, p.skin, [0, -.105, .146], [.09, .05, .04]);
  // A moulded hair cap with a lowered back; the face remains unobstructed.
  ellipsoid(head, p.hair, [0, .145, -.055], [.222, .19, .169]);
  ellipsoid(head, p.hair, [0, .218, .012], [.208, .08, .16]);
  [-1, 1].forEach(side => ellipsoid(head, p.hair, [side * .175, .092, .078], [.037, .102, .055]));
  const hat = group(head);
  if (isBoy) {
    [-1, 1].forEach(side => ellipsoid(hat, p.hair, [side * .15, .265, -.02], [.078, .075, .075]));
    tube(hat, [[-.16, .285, .03], [0, .297, .11], [.16, .285, .03]], '#b6a484', .012);
  } else if (isBoatman) {
    const straw = new THREE.Mesh(new THREE.ConeGeometry(.35, .13, 24, 1, true), material(p.hat, { side: THREE.DoubleSide }));
    straw.position.y = .30; hat.add(straw);
    mesh(hat, new THREE.TorusGeometry(.324, .012, 5, 24), '#b3a78b', [0, .25, 0]).rotation.x = Math.PI / 2;
    tube(head, [[-.18, .21, .02], [-.145, -.13, .10], [0, -.17, .12], [.145, -.13, .10], [.18, .21, .02]], p.trim, .006);
  } else if (!isLiu) {
    // Soft cloth cap and tied bun, avoiding the imperial/court silhouette.
    ellipsoid(hat, p.hat, [0, .278, -.02], [.198, .094, .16]);
    ellipsoid(hat, p.hair, [0, .34, -.07], [.09, .075, .085]);
    const band = mesh(hat, clothGeometry([[.25, .205, .169], [.28, .201, .166]], 0, 22), p.trim, [0, 0, -.01]);
    block(hat, '#afa585', [0, .275, .158], [.042, .025, .008]);
    if (kind === 'guestB') {
      ellipsoid(head, p.hair, [0, -.155, .117], [.065, .112, .044]);
      tube(head, [[-.09, -.032, .16], [-.045, -.026, .194], [0, -.04, .20], [.045, -.026, .194], [.09, -.032, .16]], p.hair, .014);
    } else if (kind === 'guestA') {
      tube(head, [[-.078, -.027, .18], [-.04, -.021, .20], [0, -.032, .204]], p.hair, .01);
      tube(head, [[0, -.032, .204], [.04, -.021, .20], [.078, -.027, .18]], p.hair, .01);
    }
  } else {
    for (const side of [-1, 1]) {
      const rim = mesh(head, new THREE.TorusGeometry(.057, .006, 5, 18), '#4c5350', [side * .081, .074, .197]);
      rim.scale.y = .75;
    }
    tube(head, [[-.025, .077, .204], [0, .087, .21], [.025, .077, .204]], '#4c5350', .005);
  }
  const shoulders = [], elbows = [], hands = [];
  [-1, 1].forEach(side => {
    const shoulder = group(body, [side * .255, .405, 0]); shoulders.push(shoulder);
    mesh(shoulder, sleeveGeometry, p.robe, [0, 0, 0], [1, 1, 1], { side: THREE.DoubleSide });
    const elbow = group(shoulder, [0, -.30, 0]); elbows.push(elbow);
    mesh(elbow, cuffGeometry, p.robe, [0, 0, 0], [1, 1, 1], { side: THREE.DoubleSide });
    mesh(elbow, clothGeometry([[-.28, .147, .122], [-.245, .15, .125]], 0, 18), p.inner, [0, 0, 0]);
    const hand = group(elbow, [0, -.30, 0]); hands.push(hand);
    ellipsoid(hand, p.skin, [0, -.025, .005], [.062, .086, .042]);
    ellipsoid(hand, p.skin, [-side * .052, -.018, .025], [.026, .048, .028]);
    for (let finger = 0; finger < 3; finger++) ellipsoid(hand, p.skin, [(finger - 1) * .028, -.086, .012], [.014, .028, .026]);
  });
  const cup = group(hands[1], [0, -.025, .065]);
  mesh(cup, new THREE.CylinderGeometry(.055, .034, .075, 18), '#dcdac6', [0, .03, 0]);
  mesh(cup, new THREE.TorusGeometry(.053, .005, 5, 18), '#b5b79e', [0, .068, 0]).rotation.x = Math.PI / 2;
  mesh(cup, new THREE.CylinderGeometry(.046, .046, .003, 18), '#8c8061', [0, .067, 0]);
  cup.visible = false;cup.scale.setScalar(1.5);cup.position.z=.12;
  const paddle = group(hands[1], [0, -.07, .02]);
  mesh(paddle, cylinder, '#766f56', [0, -.55, 0], [.025, 1.2, .025]);
  const blade = ellipsoid(paddle, '#77745e', [0, -1.15, 0], [.10, .32, .028]);
  paddle.visible = isBoatman;

  root.userData = {
    kind, body, head, hands, shoulders, elbows, eyes, brows, mouth, surprisedMouth, happyMouth, cup, paddle,
    seated: options.seated ?? (kind === 'guestA' || kind === 'guestB'),
    update(time = 0, pose = 'idle', phase = 0) {
      const seated = this.seated || ['sit','drink','sitdown'].includes(pose);
      const tending = pose === 'tend';
      const resting = seated || tending;
      const sitAmount=pose==='sitdown'?THREE.MathUtils.smoothstep(phase,0,1):pose==='farewell'?1-THREE.MathUtils.smoothstep(phase,0,.35):(resting?1:0);
      const breath = Math.sin(time * 1.7 + (kind.length * .7)) * .008;
      body.position.y = .73-.35*sitAmount + breath;
      body.rotation.set(tending ? .22 : 0, 0, 0);
      head.rotation.set(0, Math.sin(time * .35) * .025, 0);
      shoulders.forEach((s, i) => s.rotation.set(0, 0, i ? -.13 : .13));
      elbows.forEach(e => e.rotation.set(-.1, 0, 0));
      legs.position.y = -.17*sitAmount;
      thighs.forEach((thigh, i) => {
        thigh.rotation.set(-1.35*sitAmount,(i ? -.3 : .3)*sitAmount,(i ? -.25 : .25)*sitAmount);
        shins[i].rotation.x = 1.5*sitAmount;
      });
      if (!isLiu) {
        skirt.scale.set(1+.32*sitAmount,1-.48*sitAmount,1+.45*sitAmount);
        hem.scale.copy(skirt.scale);
      }
      if (seated) {
        shoulders[0].rotation.x = -.48; shoulders[1].rotation.x = -.48;
        elbows[0].rotation.x = -.55; elbows[1].rotation.x = -.55;
      }
      cup.visible = ['drink','toast','cupSit'].includes(pose);cup.rotation.x=0; paddle.visible = pose === 'row' || (isBoatman && pose === 'idle');
      const blink = Math.sin(time * 2.31 + kind.length) > .989 ? .15 : 1;
      eyes.forEach(e => e.scale.y = blink);brows.forEach(e=>e.position.y=0);mouth.visible=true;surprisedMouth.visible=false;happyMouth.visible=false;
      const action = Math.sin(Math.max(0, Math.min(1, phase)) * Math.PI);
      if (pose === 'greet') {
        const reveal=THREE.MathUtils.smoothstep(phase,0,.35),delight=THREE.MathUtils.smoothstep(phase,.35,.75);
        eyes.forEach(e=>e.scale.y=1+reveal*(.75-.45*delight));brows.forEach(e=>e.position.y=.047*reveal);
        mouth.visible=false;surprisedMouth.visible=delight<.55;happyMouth.visible=delight>=.55;
        body.position.y+=reveal*.08;body.rotation.x=.12*delight;
        shoulders[1].rotation.set(-.5-1.15*reveal,0,.5*reveal);
        shoulders[0].rotation.set(-.5-.45*reveal,0,.32*reveal);
        elbows[1].rotation.x=-.6+Math.sin(time*5)*.16*delight;
        head.rotation.set(-.06*reveal,-.12*reveal,-.035*reveal);
      } else if (pose==='toast'||pose==='cupSit') {
        const lift=pose==='cupSit'?.18:THREE.MathUtils.smoothstep(phase,0,.72);
        shoulders[1].rotation.set(-.5-.48*lift,-.12,-.25);elbows[1].rotation.x=-.7-.7*lift;
        shoulders[0].rotation.set(-.5-.55*lift,.12,.34);elbows[0].rotation.x=-.6;
        head.rotation.x=.05*lift;happyMouth.visible=true;mouth.visible=false;
      } else if (pose === 'drink') {
        shoulders[1].rotation.set(-.48 - .57 * action, 0, -.13);
        elbows[1].rotation.x = -.55 - 1.15 * action;
        cup.rotation.x = 1.42;
        head.rotation.x = -.17 * action;
      } else if (pose === 'bow'||pose==='farewell') {
        const bow=pose==='farewell'?Math.sin(THREE.MathUtils.smoothstep(phase,.35,1)*Math.PI):action;
        body.rotation.x=.30*bow;head.rotation.x=.15*bow;
        shoulders[0].rotation.set(-1.15,0,.8);shoulders[1].rotation.set(-1.15,0,-.8);
        elbows[0].rotation.x=-1;elbows[1].rotation.x=-1;
      } else if (pose === 'row') {
        const stroke = Math.sin(time * 1.7);
        body.rotation.y = stroke * .06;
        shoulders[1].rotation.set(-.66 + stroke * .25, 0, -.32);
        shoulders[0].rotation.set(-.7 + stroke * .25, -.3, -.15);
        elbows[0].rotation.x = -.7; elbows[1].rotation.x = -.6;
        paddle.rotation.z = -.30;
      } else if (pose === 'tend') {
        shoulders[1].rotation.x = -.9 + Math.sin(time * 1.3) * .13;
        shoulders[0].rotation.x = -.4;
        elbows[1].rotation.x = -.4;
        head.rotation.x = .15;
      } else if (pose === 'walk') {
        const stride = Math.sin(time * 5.5);
        thighs[0].rotation.x = stride * .28;
        thighs[1].rotation.x = -stride * .28;
        shoulders[0].rotation.x = -stride * .16;
        shoulders[1].rotation.x = stride * .16;
        body.position.y += Math.abs(stride) * .015;
      } else if (pose === 'admire') {
        head.rotation.set(-.10 + Math.sin(time * .4) * .025, -.08, 0);
        shoulders[0].rotation.x = .12;
        shoulders[1].rotation.x = .12;
      }
      if(pose==='toast'||pose==='cupSit'){cup.rotation.x=-(shoulders[1].rotation.x+elbows[1].rotation.x);cup.rotation.z=-shoulders[1].rotation.z;}
    },
  };
  root.userData.update(0, options.pose ?? (kind === 'boy' ? 'tend' : 'idle'), 0);
  return root;
}
