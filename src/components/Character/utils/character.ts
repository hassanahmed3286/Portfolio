import * as THREE from "three";
import { GLTF, GLTFLoader } from "three-stdlib";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { setCharTimeline, setAllTimeline } from "../../utils/GsapScroll";
import { decryptFile } from "./decrypt";

const tint = (mesh: THREE.Mesh, color: string) => {
  const material = (
    mesh.material as THREE.Material
  ).clone() as THREE.MeshStandardMaterial;
  material.color = new THREE.Color(color);
  mesh.material = material;
};

const setCharacter = (
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
) => {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  /**
   * Loads the character and gets it completely ready to draw. Everything that
   * affects how it is drawn (colours, lights, reflections) has to be in place
   * before compileAsync, otherwise the browser freezes while it redoes the work
   * on the first visible frame.
   */
  const loadCharacter = async (
    environmentReady: Promise<void>,
    isDisposed: () => boolean
  ): Promise<GLTF | null> => {
    const file = await decryptFile(
      "/models/character-web.enc",
      "MyCharacter12"
    );
    const gltf = (await loader.parseAsync(file, "")) as GLTF;
    await environmentReady;
    if (isDisposed()) return null;

    const character = gltf.scene;
    const textures = new Set<THREE.Texture>();
    character.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Change clothing colors to match site theme
      if (mesh.name === "BODY.SHIRT") tint(mesh, "#8B4513");
      else if (mesh.name === "Pant") tint(mesh, "#000000");

      const material = mesh.material as THREE.MeshPhysicalMaterial;
      if (material.transmission > 0) {
        // Real glass makes the whole scene render twice per frame. On these thin
        // frames plain, slightly darker transparency looks the same.
        material.transmission = 0;
        material.color.multiplyScalar(0.3);
        material.transparent = true;
        material.opacity = 0.5;
      }
      Object.values(material).forEach((value) => {
        if (value instanceof THREE.Texture) textures.add(value);
      });
    });
    character.getObjectByName("footR")!.position.y = 3.36;
    character.getObjectByName("footL")!.position.y = 3.36;

    setCharTimeline(character, camera);
    setAllTimeline();
    scene.add(character);

    await renderer.compileAsync(scene, camera);
    if (isDisposed()) return null;
    textures.forEach((texture) => renderer.initTexture(texture));
    return gltf;
  };

  return { loadCharacter };
};

export default setCharacter;
