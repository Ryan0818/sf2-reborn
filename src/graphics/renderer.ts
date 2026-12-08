import * as THREE from 'three';

/**
 * Generates a high-contrast studio/tactical procedural environment map via PMREMGenerator
 * so Golden Dragon guns, corrugated steel containers, and tempered glass gleam realistically!
 */
export function createTacticalEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x132033);

  // Overhead cool tactical LED strip lights
  const stripGeo = new THREE.PlaneGeometry(18, 2.5);
  const coolLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.8, 3.4), side: THREE.DoubleSide });
  const warmLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.2, 1.3), side: THREE.DoubleSide });
  const cyanRimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.4, 3.0), side: THREE.DoubleSide });

  const top1 = new THREE.Mesh(stripGeo, coolLightMat);
  top1.position.set(0, 12, -5);
  top1.rotation.x = Math.PI / 2;
  envScene.add(top1);

  const top2 = new THREE.Mesh(stripGeo, coolLightMat);
  top2.position.set(0, 12, 5);
  top2.rotation.x = Math.PI / 2;
  envScene.add(top2);

  // Warm side bounce panel (gives rich gold reflections!)
  const sideWarm = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), warmLightMat);
  sideWarm.position.set(14, 4, 4);
  sideWarm.rotation.y = -Math.PI / 2;
  envScene.add(sideWarm);

  // Cool cyan opposing rim panel
  const sideCyan = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), cyanRimMat);
  sideCyan.position.set(-14, 4, -4);
  sideCyan.rotation.y = Math.PI / 2;
  envScene.add(sideCyan);

  // Dark metallic floor bounce
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ color: 0x0a1019, side: THREE.DoubleSide })
  );
  floor.position.set(0, -10, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

export function createMainRenderer(container: HTMLElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  return renderer;
}
