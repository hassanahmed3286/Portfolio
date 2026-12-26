import { Quaternion, Vector3 } from "three";

/**
 * Just enough physics for the tech stack: balls pulled towards the middle,
 * bumping into and rolling off each other and the mouse. A general physics
 * engine did the same job with a two megabyte download.
 */
export type Ball = {
  radius: number;
  mass: number;
  position: Vector3;
  velocity: Vector3;
  spin: Vector3;
  rotation: Quaternion;
  // Where it was one step ago, to draw smoothly between two steps
  lastPosition: Vector3;
  lastRotation: Quaternion;
};

const STEP = 1 / 60;
const MAX_STEPS = 3;
const PASSES = 4;
const FRICTION = 0.2;
const LINEAR_DAMPING = 1 / (1 + 0.75 * STEP);
const SPIN_DAMPING = 1 / (1 + 0.15 * STEP);
const POINTER_RADIUS = 2;

export const createBall = (radius: number, position: Vector3): Ball => ({
  radius,
  mass: (4 / 3) * Math.PI * radius ** 3,
  position,
  velocity: new Vector3(),
  spin: new Vector3(),
  rotation: new Quaternion(),
  lastPosition: position.clone(),
  lastRotation: new Quaternion(),
});

export const createBallPhysics = (balls: Ball[]) => {
  // The mouse is an invisible ball that nothing can push away
  const pointer = createBall(POINTER_RADIUS, new Vector3(100, 100, 100));
  pointer.mass = Infinity;
  let pointerIsIn = false;
  const target = new Vector3();
  const normal = new Vector3();
  const slip = new Vector3();
  const cross = new Vector3();
  const turn = new Quaternion();
  let rest = 0;

  const collide = (a: Ball, b: Ball) => {
    normal.subVectors(b.position, a.position);
    const reach = a.radius + b.radius;
    const distanceSq = normal.lengthSq();
    if (distanceSq >= reach * reach || distanceSq === 0) return;
    const distance = Math.sqrt(distanceSq);
    normal.divideScalar(distance);

    const inverseA = 1 / a.mass;
    const inverseB = 1 / b.mass;
    const inverseSum = inverseA + inverseB;

    // Ease overlapping balls apart
    const overlap = (Math.max(0, reach - distance - 0.01) * 0.2) / inverseSum;
    a.position.addScaledVector(normal, -overlap * inverseA);
    b.position.addScaledVector(normal, overlap * inverseB);

    slip.subVectors(b.velocity, a.velocity);
    const approach = slip.dot(normal);
    if (approach >= 0) return;
    const push = -approach / inverseSum;
    a.velocity.addScaledVector(normal, -push * inverseA);
    b.velocity.addScaledVector(normal, push * inverseB);

    // Rubbing surfaces make the balls roll
    slip.addScaledVector(normal, -approach);
    cross
      .copy(a.spin)
      .multiplyScalar(a.radius)
      .addScaledVector(b.spin, b.radius)
      .cross(normal);
    slip.sub(cross);
    const speed = slip.length();
    if (speed < 1e-5) return;
    slip.divideScalar(speed);
    // A solid ball resists rubbing with 2/7 of its mass
    const rub = Math.min(FRICTION * push, speed / (3.5 * inverseSum));
    a.velocity.addScaledVector(slip, rub * inverseA);
    b.velocity.addScaledVector(slip, -rub * inverseB);
    cross.crossVectors(normal, slip).multiplyScalar(2.5 * rub);
    a.spin.addScaledVector(cross, inverseA / a.radius);
    b.spin.addScaledVector(cross, inverseB / b.radius);
  };

  const step = () => {
    pointer.lastPosition.copy(pointer.position);
    if (pointerIsIn) pointer.position.lerp(target, 0.2);
    else pointer.position.copy(target);
    pointer.velocity
      .subVectors(pointer.position, pointer.lastPosition)
      .divideScalar(STEP);
    if (!pointerIsIn) pointer.velocity.set(0, 0, 0);
    pointerIsIn = true;

    for (const ball of balls) {
      ball.lastPosition.copy(ball.position);
      ball.lastRotation.copy(ball.rotation);
      const pull = (STEP * ball.radius) / ball.mass;
      normal.copy(ball.position).normalize();
      ball.velocity.x -= normal.x * 50 * pull;
      ball.velocity.y -= normal.y * 150 * pull;
      ball.velocity.z -= normal.z * 50 * pull;
      ball.velocity.multiplyScalar(LINEAR_DAMPING);
      ball.spin.multiplyScalar(SPIN_DAMPING);
    }

    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 0; i < balls.length; i++) {
        collide(pointer, balls[i]);
        for (let j = i + 1; j < balls.length; j++) collide(balls[i], balls[j]);
      }
    }

    for (const ball of balls) {
      ball.position.addScaledVector(ball.velocity, STEP);
      const angle = ball.spin.length() * STEP;
      if (angle < 1e-6) continue;
      normal.copy(ball.spin).normalize();
      ball.rotation
        .premultiply(turn.setFromAxisAngle(normal, angle))
        .normalize();
    }
  };

  return {
    movePointer: (x: number, y: number) => target.set(x, y, 0),
    /** Moves time on; returns how far we are between the last two steps. */
    advance: (delta: number) => {
      // On a slow computer the balls slow down rather than pile up more work
      rest = Math.min(rest + delta, STEP * MAX_STEPS);
      while (rest >= STEP) {
        step();
        rest -= STEP;
      }
      return rest / STEP;
    },
  };
};
