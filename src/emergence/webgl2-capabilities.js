/**
 * Runtime capability probe for the WebGL2 simulation path.
 * Tests the exact float render-target format used by the simulation instead
 * of treating extension presence as proof that framebuffer creation works.
 */
export function inspectWebGL2Capabilities(gl) {
  if (!gl || typeof gl.texStorage2D !== 'function') {
    return Object.freeze({
      webgl2: false,
      floatColorBuffer: false,
      rgba32fFramebuffer: false,
      gpuResidentSimulation: false,
      maxTextureSize: 0,
      maxEntitySlots: 0
    });
  }

  const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
  const floatColorBuffer = !!gl.getExtension('EXT_color_buffer_float');
  const previousFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const previousTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  let rgba32fFramebuffer = false;

  try {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, 2, 0, gl.RGBA, gl.FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    rgba32fFramebuffer = floatColorBuffer
      && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    rgba32fFramebuffer = false;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, previousFramebuffer);
    gl.bindTexture(gl.TEXTURE_2D, previousTexture);
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
  }

  const vertexTextureUnits = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) || 0;
  const maxDrawBuffers = gl.getParameter(gl.MAX_DRAW_BUFFERS) || 0;
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [0, 0];
  const maxEntitySlots = Math.min(maxTextureSize * maxTextureSize, 16777216);

  return Object.freeze({
    webgl2: true,
    floatColorBuffer,
    rgba32fFramebuffer,
    gpuResidentSimulation: rgba32fFramebuffer && vertexTextureUnits > 0,
    maxTextureSize,
    maxEntitySlots,
    vertexTextureUnits,
    maxDrawBuffers,
    maxViewport: [viewport[0], viewport[1]]
  });
}
