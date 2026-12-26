let ready: { canvas: HTMLCanvasElement; context: WebGL2RenderingContext } | null =
  null;

/**
 * The canvas for the tech stack balls. Starting a 3D canvas freezes the page
 * for a moment, so it is done early, while the loading screen hides it.
 */
export const getTechCanvas = () => {
  if (ready && !ready.context.isContextLost()) return ready;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    premultipliedAlpha: true,
  });
  // Asking for the first extension is what makes the browser really start it
  context?.getExtension("KHR_parallel_shader_compile");
  ready = context && { canvas, context };
  return ready;
};
