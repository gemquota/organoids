/**
 * Non-blocking GPU-to-CPU inspection for RGBA32F ping-pong state.
 *
 * request() queues one PIXEL_PACK_BUFFER read and fence. poll() never waits:
 * it returns pending until the GPU signals, then copies the completed bytes.
 * This is an explicit inspection/checkpoint boundary, not a per-frame path.
 */
export class WebGL2StateReadback {
  static create(gl, state) {
    if (!gl || !state || state.destroyed ||
        typeof gl.createBuffer !== 'function' ||
        typeof gl.fenceSync !== 'function' ||
        typeof gl.clientWaitSync !== 'function' ||
        typeof gl.getBufferSubData !== 'function' ||
        typeof gl.readPixels !== 'function' ||
        typeof gl.isContextLost !== 'function') return null;
    const d = state.getDiagnostics();
    if (!d || !Number.isInteger(d.capacity) || d.capacity < 1) return null;
    try {
      return new WebGL2StateReadback(gl, state);
    } catch {
      return null;
    }
  }

  constructor(gl, state) {
    this.gl = gl;
    this.state = state;
    this.capacity = state.capacity;
    this.width = state.width;
    this.height = state.height;
    this.byteLength = this.capacity * 4 * Float32Array.BYTES_PER_ELEMENT;
    this.buffer = gl.createBuffer();
    if (!this.buffer) throw new Error('Unable to allocate pixel-pack buffer');
    this.pending = null;
    this.nextToken = 1;
    this.requestCount = 0;
    this.completedCount = 0;
    this.cancelledCount = 0;
    this.failedCount = 0;
    this.destroyed = false;
    const previous = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    try {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, this.byteLength, gl.STREAM_READ);
    } catch (error) {
      gl.deleteBuffer(this.buffer);
      this.buffer = null;
      throw error;
    } finally {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, previous);
    }
  }

  request() {
    if (this.destroyed || this.pending || this.state.destroyed ||
        this.state.capacity !== this.capacity || this.state.width !== this.width ||
        this.state.height !== this.height || this.gl.isContextLost()) return null;
    const gl = this.gl;
    const framebuffer = this.state.readFramebuffer;
    if (!framebuffer) return null;
    const previousFramebuffer = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    const previousBuffer = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    const previousReadBuffer = gl.getParameter(gl.READ_BUFFER);
    let sync = null;
    try {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
      gl.readPixels(0, 0, this.state.width, this.state.height, gl.RGBA, gl.FLOAT, 0);
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        this.failedCount++;
        return null;
      }
      gl.flush();
      const token = this.nextToken++;
      this.pending = {
        token,
        sync,
        generation: this.state.generation,
        passCount: this.state.passCount,
        width: this.state.width,
        height: this.state.height
      };
      this.requestCount++;
      return token;
    } catch {
      if (sync) gl.deleteSync(sync);
      this.failedCount++;
      return null;
    } finally {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, previousBuffer);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previousFramebuffer);
      if (previousReadBuffer !== null && previousReadBuffer !== undefined) gl.readBuffer(previousReadBuffer);
    }
  }

  poll(token = null) {
    if (this.destroyed || !this.pending) return {status: 'idle'};
    const pending = this.pending;
    if (token !== null && token !== pending.token) return {status: 'stale', token};
    const gl = this.gl;
    if (gl.isContextLost()) {
      this._discard(true);
      return {status: 'context-lost', token: pending.token};
    }
    const result = gl.clientWaitSync(pending.sync, 0, 0);
    if (result === gl.TIMEOUT_EXPIRED) return {status: 'pending', token: pending.token};
    if (result !== gl.ALREADY_SIGNALED && result !== gl.CONDITION_SATISFIED) {
      this._discard(gl.isContextLost());
      this.failedCount++;
      return {status: 'failed', token: pending.token};
    }
    const previous = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    const data = new Float32Array(this.capacity * 4);
    try {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
    } catch {
      this._discard(gl.isContextLost());
      this.failedCount++;
      return {status: 'failed', token: pending.token};
    } finally {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, previous);
    }
    gl.deleteSync(pending.sync);
    this.pending = null;
    this.completedCount++;
    return {
      status: 'ready',
      token: pending.token,
      data,
      width: pending.width,
      height: pending.height,
      generation: pending.generation,
      passCount: pending.passCount,
      bytes: this.byteLength
    };
  }

  cancel() {
    if (!this.pending) return false;
    this._discard(this.gl.isContextLost());
    this.cancelledCount++;
    return true;
  }

  _discard(contextLost) {
    if (!this.pending) return;
    if (!contextLost) this.gl.deleteSync(this.pending.sync);
    this.pending = null;
  }

  getDiagnostics() {
    return Object.freeze({
      backend: 'webgl2-pbo-fenced-readback',
      capacity: this.capacity,
      bytesPerRequest: this.byteLength,
      pending: Boolean(this.pending),
      pendingToken: this.pending?.token ?? null,
      requestCount: this.requestCount,
      completedCount: this.completedCount,
      cancelledCount: this.cancelledCount,
      failedCount: this.failedCount,
      destroyed: this.destroyed,
      contextLost: this.gl.isContextLost()
    });
  }

  destroy() {
    if (this.destroyed) return;
    this.cancel();
    this.destroyed = true;
    if (this.buffer && !this.gl.isContextLost()) this.gl.deleteBuffer(this.buffer);
    this.buffer = null;
    this.capacity = 0;
    this.width = 0;
    this.height = 0;
    this.byteLength = 0;
  }
}
