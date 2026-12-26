import * as THREE from "three";
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./utils/motion";
import { getTechCanvas } from "./utils/techCanvas";
import { Ball, createBall, createBallPhysics } from "./utils/ballPhysics";

const imageUrls = [
  "/images/react2.webp",
  "/images/next2.webp",
  "/images/node2.webp",
  "/images/express.webp",
  "/images/mongo.webp",
  "/images/mysql.webp",
  "/images/typescript.webp",
  "/images/javascript.webp",
];

// How light falls on a ball, worked out once and saved: left what a logo is
// multiplied by, right the shine added on top (both stored as sqrt(x / 2))
const lightUrl = "/images/ball-light.webp";

const BALLS = 30;
const MAX_PIXEL_RATIO = 1.5;
const MIN_PIXEL_RATIO = 0.75;

// How every logo is turned on its ball to begin with
const LOGO_TURN = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(0.3, 1, 1)
);

// With reduced motion the balls stand still in rows instead of flying in
const restingPosition = (i: number) =>
  new THREE.Vector3(
    ((i % 8) - 3.5) * 2.1,
    (1.5 - Math.floor(i / 8)) * 2.1 - 1,
    0
  );

const startPosition = () => {
  const spread = THREE.MathUtils.randFloatSpread;
  return new THREE.Vector3(spread(20), spread(20) - 25, spread(20) - 10);
};

const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

/** Unpacks an image away from the main thread, so scrolling is not held up. */
const loadImage = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  const image = await createImageBitmap(blob, {
    imageOrientation: "flipY",
    premultiplyAlpha: "none",
  });
  const texture = new THREE.Texture(image as unknown as HTMLImageElement);
  texture.flipY = false;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
};

/**
 * Draws the balls with the saved light. The soft shading where balls are close
 * together is worked out per corner of a ball: how much of its view the other
 * balls block. Both are far cheaper than lighting and shadows for every pixel.
 */
const vertexShader = `
  uniform vec4 spheres[${BALLS}];
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vToCamera;
  varying float vShade;
  void main() {
    mat4 ball = modelMatrix * instanceMatrix;
    vec3 middle = ball[3].xyz;
    vec4 here = ball * vec4(position, 1.0);
    vec3 outward = normalize(here.xyz - middle);
    vec4 seen = viewMatrix * here;
    vUv = uv;
    vNormal = mat3(viewMatrix) * outward;
    vToCamera = -seen.xyz;
    gl_Position = projectionMatrix * seen;
    vShade = 1.0;
    for (int i = 0; i < ${BALLS}; i++) {
      vec3 apart = spheres[i].xyz - middle;
      if (dot(apart, apart) < 0.0001) continue;
      vec3 way = spheres[i].xyz - here.xyz;
      float far = dot(way, way);
      float size = spheres[i].w * spheres[i].w;
      float facing = max(0.0, dot(outward, way) * inversesqrt(far));
      vShade *= 1.0 - 0.75 * facing * min(1.0, size / far);
    }
  }
`;

const fragmentShader = `
  uniform sampler2D logo;
  uniform sampler2D light;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vToCamera;
  varying float vShade;
  void main() {
    vec3 toCamera = normalize(vToCamera);
    vec3 right = normalize(vec3(toCamera.z, 0.0, -toCamera.x));
    vec3 up = cross(toCamera, right);
    vec3 normal = normalize(vNormal);
    vec2 spot = vec2(dot(right, normal), dot(up, normal)) * 0.495 + 0.5;
    vec3 lit = texture2D(light, vec2(spot.x * 0.5, spot.y)).rgb;
    vec3 shine = texture2D(light, vec2(spot.x * 0.5 + 0.5, spot.y)).rgb;
    vec3 color = texture2D(logo, vUv).rgb * lit * lit * 2.0 + shine * shine * 2.0;
    color *= mix(vec3(0.005, 0.0, 0.025), vec3(1.0), vShade);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const setScene = (container: HTMLElement) => {
  const ready = getTechCanvas();
  if (!ready) return;
  const reducedMotion = prefersReducedMotion();
  const renderer = new THREE.WebGLRenderer(ready);
  // This check freezes the page for most of a second; it only helps developers
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  const canvas = renderer.domElement;
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32.5, 1, 1, 100);
  camera.position.z = 20;

  const balls: Ball[] = Array.from({ length: BALLS }, (_, i) =>
    createBall(
      [0.7, 1, 0.8, 1, 1][Math.floor(Math.random() * 5)],
      reducedMotion ? restingPosition(i) : startPosition()
    )
  );
  const physics = createBallPhysics(balls);
  const spheres = { value: balls.map(() => new THREE.Vector4()) };
  const light = { value: null as THREE.Texture | null };

  // One drawing per logo instead of one per ball
  const geometry = new THREE.SphereGeometry(1, 40, 32);
  const byLogo = imageUrls.map((): Ball[] => []);
  balls.forEach((ball) =>
    byLogo[Math.floor(Math.random() * byLogo.length)].push(ball)
  );
  const groups = byLogo.map((members) => {
    const logo = { value: null as THREE.Texture | null };
    const material = new THREE.ShaderMaterial({
      uniforms: { spheres, light, logo },
      vertexShader,
      fragmentShader,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, members.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = members.length > 0;
    scene.add(mesh);
    return { members, logo, material, mesh };
  });

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  const draw = (between: number) => {
    let index = 0;
    for (const { members, mesh } of groups) {
      members.forEach((ball, i) => {
        position.lerpVectors(ball.lastPosition, ball.position, between);
        rotation
          .slerpQuaternions(ball.lastRotation, ball.rotation, between)
          .multiply(LOGO_TURN);
        scale.setScalar(ball.radius);
        mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
        spheres.value[index++].set(
          position.x,
          position.y,
          position.z,
          ball.radius
        );
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    renderer.render(scene, camera);
  };

  let disposed = false;
  let isReady = false;
  let isVisible = false;
  let frame = 0;
  let last = 0;
  let slowFrames = 0;

  const animate = (now: number) => {
    frame = requestAnimationFrame(animate);
    const delta = Math.max(0, now - last) / 1000;
    last = now;
    draw(physics.advance(delta));

    // Graphics chip can't keep up: draw fewer pixels, keep it smooth
    slowFrames = delta > 0.022 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 20 && renderer.getPixelRatio() > MIN_PIXEL_RATIO) {
      slowFrames = 0;
      renderer.setPixelRatio(
        Math.max(MIN_PIXEL_RATIO, renderer.getPixelRatio() * 0.8)
      );
    }
  };

  // Runs only while it is on screen
  const update = () => {
    cancelAnimationFrame(frame);
    if (!isReady || !isVisible || disposed) return;
    if (reducedMotion) {
      draw(1);
      return;
    }
    last = performance.now();
    frame = requestAnimationFrame(animate);
  };

  const visibility = new IntersectionObserver((entries) => {
    // A busy browser can hand over several reports at once; the last is current
    isVisible = entries[entries.length - 1].isIntersecting;
    update();
  });
  visibility.observe(container);

  const size = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Resizing wipes the canvas
    if (isReady) draw(1);
  });
  size.observe(container);

  const onPointerMove = (event: PointerEvent) => {
    const halfHeight =
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    physics.movePointer(
      ((event.offsetX / canvas.clientWidth) * 2 - 1) *
        halfHeight *
        camera.aspect,
      (1 - (event.offsetY / canvas.clientHeight) * 2) * halfHeight
    );
  };
  canvas.addEventListener("pointermove", onPointerMove);

  // Everything is prepared in small portions while the visitor scrolls down
  const prepare = async () => {
    const slots = [light, ...groups.map(({ logo }) => logo)];
    const images = await Promise.all(
      [lightUrl, ...imageUrls].map((url) => loadImage(url))
    );
    for (const [i, image] of images.entries()) {
      if (disposed) return;
      slots[i].value = image;
      renderer.initTexture(image);
      await nextFrame();
    }
    if (disposed) return;
    await renderer.compileAsync(scene, camera);
    if (disposed) return;
    isReady = true;
    update();
  };
  prepare().catch((error) =>
    console.error("Error preparing the tech stack:", error)
  );

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    visibility.disconnect();
    size.disconnect();
    canvas.removeEventListener("pointermove", onPointerMove);
    light.value?.dispose();
    groups.forEach(({ logo, material, mesh }) => {
      logo.value?.dispose();
      material.dispose();
      mesh.dispose();
    });
    geometry.dispose();
    renderer.dispose();
    canvas.remove();
  };
};

const TechStack = () => {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => setScene(container.current!), []);

  return (
    <div className="techstack">
      <h2> My Techstack</h2>
      <div className="tech-canvas" ref={container}></div>
    </div>
  );
};

export default TechStack;
