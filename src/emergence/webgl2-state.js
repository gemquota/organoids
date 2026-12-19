/**
 * Texture-backed ping-pong storage for persistent WebGL2 simulation state.
 *
 * A fragment pass samples readTexture and writes writeTexture. swap() makes
 * the completed target the next frame's source. RGBA32F renderability is
 * checked explicitly; callers must retain their CPU fallback when unavailable.
 */
export class WebGL2StatePingPong {
  static create(gl, width, height) {
    if (!gl || typeof gl.createFramebuffer !== 'function' ||
        typeof gl.drawBuffers !== 'function' || typeof gl.texImage2D !== 'function') return null;
    if (typeof gl.getExtension !== 'function' || !gl.getExtension('EXT_color_buffer_float')) return null;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (!Number.isInteger(width) || !Number.isInteger(height) ||
        width < 1 || height < 1 || width > max || height > max) return null;
    try {
      return new WebGL2StatePingPong(gl, width, height);
    } catch {
      return null;
    }
  }

  constructor(gl, width, height) {
    this.gl = gl;
    this.width = width;
    this.height = height;
    this.capacity = width * height;
    this.readIndex = 0;
    this.generation = 1;
    this.passCount = 0;
    this.writeBound = false;
    this.destroyed = false;
    this.textures = [];
    this.framebuffers = [];
    try {
      for (let i = 0; i < 2; i++) {
        const texture = gl.createTexture();
        if (!texture) throw new Error('Unable to allocate state texture');
        this.textures.push(texture);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, null);

        const framebuffer = gl.createFramebuffer();
        if (!framebuffer) throw new Error('Unable to allocate state framebuffer');
        this.framebuffers.push(framebuffer);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('RGBA32F state framebuffer is incomplete');
        }
      }
      this.clear();
    } catch (error) {
      this.destroy();
      throw error;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  get readTexture() {
    return this.textures[this.readIndex] || null;
  }

  get writeTexture() {
    return this.textures[1 - this.readIndex] || null;
  }

  get writeFramebuffer() {
    return this.framebuffers[1 - this.readIndex] || null;
  }

  get readFramebuffer() {
    return this.framebuffers[this.readIndex] || null;
  }

  bindRead(unit = 0) {
    if (this.destroyed || (typeof this.gl.isContextLost === 'function' && this.gl.isContextLost())) return false;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.readTexture);
    return true;
  }

  uploadInitialState(data) {
    if (this.destroyed || !(data instanceof Float32Array) || data.length !== this.capacity * 4) return false;
    const gl = this.gl;
    if (typeof gl.isContextLost === 'function' && gl.isContextLost()) return false;
    for (const texture of this.textures) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.width, this.height, gl.RGBA, gl.FLOAT, data);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.readIndex = 0;
    this.passCount = 0;
    this.writeBound = false;
    return true;
  }

  bindWrite() {
    if (this.destroyed || (typeof this.gl.isContextLost === 'function' && this.gl.isContextLost())) return false;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.writeFramebuffer);
    this.gl.viewport(0, 0, this.width, this.height);
    this.writeBound = true;
    return true;
  }

  swap() {
    if (this.destroyed || !this.writeBound) return false;
    this.readIndex = 1 - this.readIndex;
    this.writeBound = false;
    this.passCount++;
    return true;
  }

  clear(value = [0, 0, 0, 0]) {
    if (this.destroyed) return false;
    const gl = this.gl;
    const previous = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    for (const framebuffer of this.framebuffers) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.clearBufferfv(gl.COLOR, 0, value);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
    this.readIndex = 0;
    this.passCount = 0;
    this.writeBound = false;
    return true;
  }

  getDiagnostics() {
    return Object.freeze({
      backend: 'webgl2-rgba32f-ping-pong',
      width: this.width,
      height: this.height,
      capacity: this.capacity,
      bytes: this.capacity * 2 * 4 * Float32Array.BYTES_PER_ELEMENT,
      generation: this.generation,
      passCount: this.passCount,
      writeBound: this.writeBound,
      contextLost: typeof this.gl.isContextLost === 'function' ? this.gl.isContextLost() : false,
      readIndex: this.readIndex,
      destroyed: this.destroyed
    });
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    const gl = this.gl;
    for (const framebuffer of this.framebuffers) if (framebuffer) gl.deleteFramebuffer(framebuffer);
    for (const texture of this.textures) if (texture) gl.deleteTexture(texture);
    this.framebuffers.length = 0;
    this.textures.length = 0;
    this.width = 0;
    this.height = 0;
    this.capacity = 0;
    this.readIndex = 0;
    this.writeBound = false;
  }
}
