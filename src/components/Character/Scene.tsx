import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import setCharacter from "./utils/character";
import setLighting from "./utils/lighting";
import { useLoading } from "../../context/LoadingProvider";
import handleResize from "./utils/resizeUtils";
import {
  handleMouseMove,
  handleTouchEnd,
  handleTouchMove,
  updateLook,
} from "./utils/mouseUtils";
import setAnimations from "./utils/animationUtils";
import { setAllTimeline } from "../utils/GsapScroll";
import { prefersReducedMotion } from "../utils/motion";
import { setProgress } from "../Loading";

// Seconds into the intro between which the head passes from the recorded
// animation to following the mouse
const LOOK_FROM = 1.2;
const LOOK_FULL = 2.4;

const Scene = () => {
  const canvasDiv = useRef<HTMLDivElement | null>(null);
  const hoverDivRef = useRef<HTMLDivElement>(null);
  const { isLoading, setLoading } = useLoading();
  const isLoadingRef = useRef(isLoading);
  const startRef = useRef<(() => void) | null>(null);

  // Begin the intro the moment the loading screen is gone
  useEffect(() => {
    isLoadingRef.current = isLoading;
    if (!isLoading) startRef.current?.();
  }, [isLoading]);

  useEffect(() => {
    const container = canvasDiv.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const reducedMotion = prefersReducedMotion();
    const scene = new THREE.Scene();

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    // This check freezes the page for about a second; it only helps developers
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.setSize(rect.width, rect.height);
    // Above 2 nobody sees the difference, but phones draw over twice the pixels
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(
      14.5,
      rect.width / rect.height,
      0.1,
      1000
    );
    camera.position.set(0, 13.1, 24.7);
    camera.zoom = 1.1;
    camera.updateProjectionMatrix();

    let disposed = false;
    let frame = 0;
    let onResize: (() => void) | undefined;
    let removeHover: (() => void) | undefined;

    let mouse = { x: 0, y: 0 };
    let interpolation = { x: 0.1, y: 0.2 };

    // Skip drawing while the character is scrolled out of view
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(container);

    const light = setLighting(scene);
    const progress = setProgress((value) => setLoading(value));
    const { loadCharacter } = setCharacter(renderer, scene, camera);

    loadCharacter(light.environmentReady, () => disposed)
      .then((gltf) => {
        if (!gltf || disposed) return;
        const character = gltf.scene;
        const { mixer, startIntro, hover } = setAnimations(gltf);
        if (hoverDivRef.current && !reducedMotion)
          removeHover = hover(gltf, hoverDivRef.current);
        const headBone = character.getObjectByName("spine006");
        const screenLight = character.getObjectByName("screenlight");

        const animatedHead = new THREE.Quaternion();
        const lookHead = new THREE.Quaternion();
        const lookEuler = new THREE.Euler();
        const look = { x: -Math.PI / 12, y: 0 };
        const clock = new THREE.Clock();
        let introTime = 0;
        let slowFrames = 0;

        const updateHead = (delta: number) => {
          if (!headBone) return;
          // Give the bone back to the animation, let it move, then lay the
          // mouse on top. Letting both write to the bone made the head twitch.
          if (introTime > 0) headBone.quaternion.copy(animatedHead);
          mixer.update(delta);
          animatedHead.copy(headBone.quaternion);
          introTime += delta;
          updateLook(look, mouse, interpolation, delta);
          lookEuler.setFromQuaternion(animatedHead);
          lookHead.setFromEuler(lookEuler.set(look.x, look.y, lookEuler.z));
          headBone.quaternion.slerp(
            lookHead,
            THREE.MathUtils.smoothstep(introTime, LOOK_FROM, LOOK_FULL)
          );
        };

        const animate = () => {
          frame = requestAnimationFrame(animate);
          const elapsed = clock.getDelta();
          if (!visible) return;
          // After a hiccup carry on from where we were instead of jumping ahead
          const delta = Math.min(elapsed, 0.05);
          if (!reducedMotion) updateHead(delta);
          light.setPointLight(screenLight);
          renderer.render(scene, camera);

          // Graphics chip can't keep up: draw fewer pixels, keep it smooth
          slowFrames = elapsed > 0.036 ? slowFrames + 1 : 0;
          if (slowFrames > 20 && renderer.getPixelRatio() > 1) {
            slowFrames = 0;
            renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.7));
          }
        };

        // First frame, drawn behind the loading screen
        mixer.update(0);
        renderer.render(scene, camera);

        onResize = () => handleResize(renderer, camera, canvasDiv, character);
        window.addEventListener("resize", onResize);

        startRef.current = () => {
          startRef.current = null;
          light.turnOnLights();
          startIntro();
          clock.start();
          animate();
        };
        progress.loaded().then(() => {
          if (!isLoadingRef.current) startRef.current?.();
        });
      })
      .catch((error) => {
        // Open the site without the character rather than loading forever
        console.error("Error loading character:", error);
        if (disposed) return;
        gsap.set(".what-box-in", { display: "flex" });
        setAllTimeline();
        progress.loaded();
      });

    const onMouseMove = (event: MouseEvent) =>
      handleMouseMove(event, (x, y) => (mouse = { x, y }));
    const onTouchMove = (event: TouchEvent) =>
      handleTouchMove(event, (x, y) => (mouse = { x, y }));
    let debounce: number | undefined;
    const onTouchStart = (event: TouchEvent) => {
      const element = event.target as HTMLElement | null;
      debounce = window.setTimeout(() => {
        element?.addEventListener("touchmove", onTouchMove, { passive: true });
      }, 200);
    };
    const onTouchEnd = () => {
      handleTouchEnd((x, y, interpolationX, interpolationY) => {
        mouse = { x, y };
        interpolation = { x: interpolationX, y: interpolationY };
      });
    };

    document.addEventListener("mousemove", onMouseMove);
    const landingDiv = document.getElementById("landingDiv");
    landingDiv?.addEventListener("touchstart", onTouchStart, { passive: true });
    landingDiv?.addEventListener("touchend", onTouchEnd);

    return () => {
      disposed = true;
      startRef.current = null;
      cancelAnimationFrame(frame);
      clearTimeout(debounce);
      observer.disconnect();
      removeHover?.();
      if (onResize) window.removeEventListener("resize", onResize);
      document.removeEventListener("mousemove", onMouseMove);
      landingDiv?.removeEventListener("touchstart", onTouchStart);
      landingDiv?.removeEventListener("touchend", onTouchEnd);
      scene.clear();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <>
      <div className="character-container">
        <div className="character-model" ref={canvasDiv}>
          <div className="character-rim"></div>
          <div className="character-hover" ref={hoverDivRef}></div>
        </div>
      </div>
    </>
  );
};

export default Scene;
