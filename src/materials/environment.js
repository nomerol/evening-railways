import * as THREE from 'three';

/**
 * Generates a balanced procedural nocturnal PMREM environment map with a deep
 * night sky dome and smooth radial Gaussian atmospheric floodlight lobes
 * (zero hard-edged rectangular cards) so water puddles and wet rails show soft,
 * organically diffused reflections instead of glowing squares.
 */
export function createNightEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const warmTint = new THREE.Color('#ffcf96');
  const coolTint = new THREE.Color('#b4d3ff');
  const pickColor = (isWarm) => (isWarm ? warmTint : coolTint).clone();

  // Soft atmospheric floodlight directions along the gantry (no zenith dome wash so water stays deep dark!)
  const lobeDirs = [
    new THREE.Vector3(-2.6, 6.8, -6.5).normalize(),
    new THREE.Vector3( 2.6, 6.8, -6.5).normalize(),
    new THREE.Vector3( 0.0, 6.4, -8.5).normalize(),
    new THREE.Vector3(-2.4, 7.2,  5.5).normalize(),
    new THREE.Vector3( 2.4, 7.2,  5.5).normalize(),
    new THREE.Vector3(-4.2, 6.6, -5.8).normalize(),
  ];
  const lobeColors = [
    pickColor(true).multiplyScalar(1.35),
    pickColor(false).multiplyScalar(1.30),
    pickColor(true).multiplyScalar(1.40),
    pickColor(false).multiplyScalar(1.05),
    pickColor(true).multiplyScalar(1.08),
    pickColor(true).multiplyScalar(0.95),
  ];

  const skyGeo = new THREE.SphereGeometry(40, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop:       { value: new THREE.Color('#02050b') },
      uHorizon:   { value: new THREE.Color('#0c172a') },
      uBottom:    { value: new THREE.Color('#030508') },
      uLobeDirs:  { value: lobeDirs },
      uLobeCols:  { value: lobeColors },
      uSigDir:    { value: new THREE.Vector3(7.5, 4.6, -7.2).normalize() },
      uSigCol:    { value: new THREE.Color('#1df285').multiplyScalar(0.52) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform vec3 uLobeDirs[6];
      uniform vec3 uLobeCols[6];
      uniform vec3 uSigDir;
      uniform vec3 uSigCol;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 col = y >= 0.0
          ? mix(uHorizon, uTop, pow(clamp(y, 0.0, 1.0), 0.50))
          : mix(uHorizon, uBottom, pow(clamp(-y, 0.0, 1.0), 0.38));

        // Localized smooth radial Gaussian light pools — zero square edges AND zero beige zenith wash
        for (int i = 0; i < 6; i++) {
          float cosA = max(0.0, dot(d, uLobeDirs[i]));
          float angSq = max(0.0, 2.0 - 2.0 * cosA);
          float softCore = exp(-angSq * 48.0);
          float softHalo = exp(-angSq * 14.0) * 0.14;
          col += uLobeCols[i] * (softCore * 0.85 + softHalo);
        }

        // Subtle localized circular emerald signal glint (no wide green tint wash)
        float sigCos = max(0.0, dot(d, uSigDir));
        float sigAngSq = max(0.0, 2.0 - 2.0 * sigCos);
        col += uSigCol * exp(-sigAngSq * 110.0) * 0.85;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const rt = pmrem.fromScene(envScene, 0.042);
  pmrem.dispose();
  skyGeo.dispose();
  skyMat.dispose();
  return rt;
}
