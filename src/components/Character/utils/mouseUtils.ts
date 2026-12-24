import * as THREE from "three";

export const handleMouseMove = (
  event: MouseEvent,
  setMousePosition: (x: number, y: number) => void
) => {
  const mouseX = (event.clientX / window.innerWidth) * 2 - 1;
  const mouseY = -(event.clientY / window.innerHeight) * 2 + 1;
  setMousePosition(mouseX, mouseY);
};

export const handleTouchMove = (
  event: TouchEvent,
  setMousePosition: (x: number, y: number) => void
) => {
  const mouseX = (event.touches[0].clientX / window.innerWidth) * 2 - 1;
  const mouseY = -(event.touches[0].clientY / window.innerHeight) * 2 + 1;
  setMousePosition(mouseX, mouseY);
};

export const handleTouchEnd = (
  setMousePosition: (
    x: number,
    y: number,
    interpolationX: number,
    interpolationY: number
  ) => void
) => {
  setTimeout(() => {
    setMousePosition(0, 0, 0.03, 0.03);
    setTimeout(() => {
      setMousePosition(0, 0, 0.1, 0.2);
    }, 1000);
  }, 2000);
};

/**
 * Eases `look` towards the mouse. `look` is kept apart from the bone itself, so
 * it never competes with the recorded animation for control of the head.
 */
export const updateLook = (
  look: { x: number; y: number },
  mouse: { x: number; y: number },
  interpolation: { x: number; y: number },
  delta: number
) => {
  // Same speed on every screen, whether it refreshes 60 or 240 times a second
  const ease = (from: number, to: number, amount: number) =>
    THREE.MathUtils.lerp(from, to, 1 - Math.pow(1 - amount, delta * 60));

  if (window.scrollY < 200) {
    const maxRotation = Math.PI / 6;
    const up = mouse.y >= 0.4 ? maxRotation : Math.max(mouse.y, -0.3);
    look.y = ease(look.y, mouse.x * maxRotation, interpolation.y);
    look.x = ease(look.x, -up - 0.5 * maxRotation, interpolation.x);
  } else if (window.innerWidth > 1024) {
    look.x = ease(look.x, -0.4, 0.03);
    look.y = ease(look.y, -0.3, 0.03);
  }
};
