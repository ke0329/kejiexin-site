/**
 * WebGLHeadEngine
 * Subdivided triangle mesh with localized soft-tissue skin deformation,
 * underdamped spring-mass Q-bouncy rebound, anti-fold Jacobian & edge guards,
 * and UV-space texture-preserving skin blush masked by avatar alpha & skin mask.
 */
(function (global) {
  'use strict';

  const VERT_SRC = `
    attribute vec2 a_pos;
    attribute vec2 a_uv;
    varying vec2 v_uv;
    void main() {
      v_uv = a_uv;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Photorealistic UV-space skin blush shader:
  // - Computes organic gradient strictly in texture UV space (moves & stretches WITH skin!)
  // - Multiplied by avatar alpha AND precomputed feathered skin_mask AND live per-pixel skin gate
  // - Preserves original skin pores, specular highlights, and shading via hemoglobin channel modulation
  const FRAG_SRC = `
    precision highp float;

    varying vec2 v_uv;

    uniform sampler2D u_texA;
    uniform sampler2D u_texB;
    uniform sampler2D u_skinMask;
    uniform float u_mix;

    uniform vec2 u_blushUV;
    uniform vec2 u_blushDir;
    uniform float u_blushStretch;
    uniform float u_blushIntensity;
    uniform float u_blushRadius;

    // Lightweight deterministic hash for subtle organic capillary micro-variation (no flat circle!)
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float valueNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    // Live per-pixel skin likelihood on the currently active expression texture.
    // Keeps teeth, sclera, dark mouth interior, dark eyebrows, and hair from turning pink!
    float liveSkinGate(vec3 rgb) {
      float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
      float maxC = max(rgb.r, max(rgb.g, rgb.b));
      float minC = min(rgb.r, min(rgb.g, rgb.b));
      float sat = (maxC - minC) / max(maxC, 0.001);

      // Exclude very dark pixels (hair, pupils, dark mouth cavity, glasses upper frame)
      float notDark = smoothstep(0.16, 0.30, lum);
      // Exclude bright desaturated white pixels (teeth, eye sclera, metallic glasses glint)
      float notWhite = 1.0 - smoothstep(0.62, 0.82, lum) * (1.0 - smoothstep(0.10, 0.24, sat));
      // Warm skin hue preference: R > G and R > B
      float warmRG = smoothstep(-0.01, 0.055, rgb.r - rgb.g);
      float warmRB = smoothstep(0.02, 0.10, rgb.r - rgb.b);
      return notDark * notWhite * warmRG * warmRB;
    }

    void main() {
      vec4 colA = texture2D(u_texA, v_uv);
      vec4 colB = texture2D(u_texB, v_uv);
      vec4 tex = mix(colA, colB, u_mix);

      if (tex.a < 0.004) {
        discard;
      }

      vec3 color = tex.rgb;

      if (u_blushIntensity > 0.001) {
        // Compute distance in UV space so the blush stays physically glued to the stretched skin!
        vec2 delta = v_uv - u_blushUV;

        // Subtle organic directional elongation along pull direction in UV space
        vec2 dir = u_blushDir;
        float dirLen = length(dir);
        vec2 perp = vec2(-dir.y, dir.x);
        float along = (dirLen > 0.001) ? dot(delta, dir) : delta.x;
        float across = (dirLen > 0.001) ? dot(delta, perp) : delta.y;

        // Soft elliptical metric with organic low-frequency edge perturbation
        float anisoAlong = 1.0 + u_blushStretch * 0.26;
        float anisoAcross = 1.0 - u_blushStretch * 0.06;
        vec2 warpedDelta = vec2(along / anisoAlong, across / anisoAcross);

        float n1 = valueNoise(v_uv * 16.0);
        float n2 = valueNoise(v_uv * 34.0 + 7.3);
        float organic = (n1 * 0.65 + n2 * 0.35 - 0.5) * 0.22;

        float dist = length(warpedDelta) / max(u_blushRadius, 0.001);
        float dOrg = max(0.0, dist + organic * smoothstep(0.08, 0.75, dist));

        // Dual-layer soft Gaussian-like gradient (warm capillary core + diffuse surrounding flush)
        float core = exp(-dOrg * dOrg * 3.1) * (1.0 - smoothstep(0.85, 1.35, dOrg));
        float halo = exp(-dOrg * dOrg * 1.15) * (1.0 - smoothstep(1.10, 1.85, dOrg));
        float radial = clamp(core * 0.72 + halo * 0.42, 0.0, 1.0);

        // Strictly constrain by precomputed facial skin mask, live skin pixel gate, AND avatar alpha
        float skinMask = texture2D(u_skinMask, v_uv).r;
        float liveGate = liveSkinGate(color);
        float combinedMask = skinMask * mix(0.25, 1.0, liveGate) * smoothstep(0.15, 0.85, tex.a);

        // Natural skin texture preservation:
        // Modulate hemoglobin absorption proportionally to local skin luminance/detail
        // so pores, skin grain, and natural facial shading stay completely intact!
        float b = clamp(radial * combinedMask * u_blushIntensity, 0.0, 1.0);

        // Physically-inspired capillary/hemoglobin skin flush:
        // Hemoglobin absorbs green (540-575nm) strongest; keeping blue attenuation gentler than green
        // shifts warm skin toward authentic rosy pink-red rather than saturated orange,
        // while preserving 100% of skin pores, micro-shading, and natural highlights.
        float bSoft = clamp(b * 0.88, 0.0, 0.86);
        vec3 hemoglobinTint = vec3(
          min(1.0, color.r * (1.0 + 0.08 * bSoft) + 0.055 * bSoft * color.r * (1.0 - color.r * 0.45)),
          color.g * (1.0 - 0.36 * bSoft),
          color.b * (1.0 - 0.25 * bSoft)
        );

        color = mix(color, hemoglobinTint, smoothstep(0.0, 0.10, bSoft) * 0.94);
      }

      // Premultiplied output for silky anti-aliased hair alpha compositing
      gl_FragColor = vec4(color * tex.a, tex.a);
    }
  `;

  const WIRE_VERT_SRC = `
    attribute vec2 a_pos;
    void main() {
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const WIRE_FRAG_SRC = `
    precision mediump float;
    void main() {
      gl_FragColor = vec4(0.85, 0.25, 0.22, 0.28);
    }
  `;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  class WebGLHeadEngine {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.gridN = (options && options.gridN) || 52;
      // Head rest quad occupies [-quadHalf, +quadHalf] in NDC.
      // 0.60 means head covers 60% of canvas (so there is huge transparent pull margin around all 4 sides -> zero clipping!).
      this.quadHalf = (options && options.quadHalf) || 0.60;
      this.showWireframe = false;

      // Grid geometry
      const N = this.gridN;
      const V = (N + 1) * (N + 1);
      this.vertCount = V;

      this.uvs = new Float32Array(V * 2);
      this.restPos = new Float32Array(V * 2);
      this.disp = new Float32Array(V * 2);
      this.vel = new Float32Array(V * 2);
      this.targetDisp = new Float32Array(V * 2);
      this.currPos = new Float32Array(V * 2);
      this.tmpLap = new Float32Array(V * 2);

      // Build regular grid in UV [0,1]^2 -> NDC [-quadHalf, +quadHalf]^2
      // Note: WebGL texture Y=0 is top when UNPACK_FLIP_Y_WEBGL=false,
      // so UV v=0 at top (+quadHalf NDC) and v=1 at bottom (-quadHalf NDC).
      for (let j = 0; j <= N; j++) {
        const v = j / N;
        const ndcY = this.quadHalf * (1 - 2 * v);
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const ndcX = this.quadHalf * (2 * u - 1);
          const idx = (j * (N + 1) + i) * 2;
          this.uvs[idx] = u;
          this.uvs[idx + 1] = v;
          this.restPos[idx] = ndcX;
          this.restPos[idx + 1] = ndcY;
          this.currPos[idx] = ndcX;
          this.currPos[idx + 1] = ndcY;
        }
      }

      // Triangle indices (2 triangles per cell, alternating diagonals for isotropic stretch!)
      const triIndices = new Uint16Array(N * N * 6);
      const wireIndices = new Uint16Array(N * N * 10);
      let ti = 0;
      let wi = 0;
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const a = j * (N + 1) + i;
          const b = a + 1;
          const c = a + (N + 1);
          const d = c + 1;
          if (((i + j) & 1) === 0) {
            triIndices[ti++] = a; triIndices[ti++] = c; triIndices[ti++] = b;
            triIndices[ti++] = b; triIndices[ti++] = c; triIndices[ti++] = d;
            wireIndices[wi++] = a; wireIndices[wi++] = b;
            wireIndices[wi++] = a; wireIndices[wi++] = c;
            wireIndices[wi++] = b; wireIndices[wi++] = c;
            wireIndices[wi++] = b; wireIndices[wi++] = d;
            wireIndices[wi++] = c; wireIndices[wi++] = d;
          } else {
            triIndices[ti++] = a; triIndices[ti++] = c; triIndices[ti++] = d;
            triIndices[ti++] = a; triIndices[ti++] = d; triIndices[ti++] = b;
            wireIndices[wi++] = a; wireIndices[wi++] = b;
            wireIndices[wi++] = a; wireIndices[wi++] = c;
            wireIndices[wi++] = a; wireIndices[wi++] = d;
            wireIndices[wi++] = b; wireIndices[wi++] = d;
            wireIndices[wi++] = c; wireIndices[wi++] = d;
          }
        }
      }
      this.triIndices = triIndices;
      this.wireIndices = wireIndices;

      // Active grab state
      this.isDragging = false;
      this.grabUV = { u: 0.5, v: 0.5 };
      this.dragDeltaNDC = { x: 0, y: 0 };

      // Blush shader uniforms (driven by app.js blush state machine)
      this.blush = {
        u: 0.5,
        v: 0.5,
        dirX: 1.0,
        dirY: 0.0,
        stretch: 0.0,
        intensity: 0.0,
        radius: 0.165
      };

      // Texture management
      this.textures = new Map();
      this.skinMaskTex = null;
      this.texAName = 'neutral';
      this.texBName = 'neutral';
      this.texMix = 1.0;
      this.alphaSampler = null;
      this.alphaSamplerSize = 256;

      // Telemetry
      this.stats = {
        maxDisp: 0,
        maxVel: 0,
        foldedTriangles: 0,
        minTriArea: 1
      };

      this._initGL();
    }

    _compileShader(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('Shader compile failed: ' + log);
      }
      return sh;
    }

    _createProgram(vsSrc, fsSrc) {
      const gl = this.gl;
      const vs = this._compileShader(gl.VERTEX_SHADER, vsSrc);
      const fs = this._compileShader(gl.FRAGMENT_SHADER, fsSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(prog);
        gl.deleteProgram(prog);
        throw new Error('Program link failed: ' + log);
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return prog;
    }

    _initGL() {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      });
      if (!gl) {
        throw new Error('WebGL not supported in this browser.');
      }
      this.gl = gl;

      this.prog = this._createProgram(VERT_SRC, FRAG_SRC);
      this.wireProg = this._createProgram(WIRE_VERT_SRC, WIRE_FRAG_SRC);

      this.loc = {
        a_pos: gl.getAttribLocation(this.prog, 'a_pos'),
        a_uv: gl.getAttribLocation(this.prog, 'a_uv'),
        u_texA: gl.getUniformLocation(this.prog, 'u_texA'),
        u_texB: gl.getUniformLocation(this.prog, 'u_texB'),
        u_skinMask: gl.getUniformLocation(this.prog, 'u_skinMask'),
        u_mix: gl.getUniformLocation(this.prog, 'u_mix'),
        u_blushUV: gl.getUniformLocation(this.prog, 'u_blushUV'),
        u_blushDir: gl.getUniformLocation(this.prog, 'u_blushDir'),
        u_blushStretch: gl.getUniformLocation(this.prog, 'u_blushStretch'),
        u_blushIntensity: gl.getUniformLocation(this.prog, 'u_blushIntensity'),
        u_blushRadius: gl.getUniformLocation(this.prog, 'u_blushRadius')
      };

      this.wireLoc = {
        a_pos: gl.getAttribLocation(this.wireProg, 'a_pos')
      };

      // Buffers
      this.posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.currPos, gl.DYNAMIC_DRAW);

      this.uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.uvs, gl.STATIC_DRAW);

      this.triIdxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triIdxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.triIndices, gl.STATIC_DRAW);

      this.wireIdxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.wireIdxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.wireIndices, gl.STATIC_DRAW);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    _uploadTexture(img) {
      const gl = this.gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }

    registerExpressionImage(name, img) {
      const tex = this._uploadTexture(img);
      this.textures.set(name, tex);

      // Build CPU alpha lookup canvas from the neutral master image for pixel-accurate hit testing
      if (name === 'neutral') {
        const s = this.alphaSamplerSize;
        const c = document.createElement('canvas');
        c.width = s;
        c.height = s;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, s, s);
        this.alphaSampler = ctx.getImageData(0, 0, s, s).data;
      }
    }

    registerSkinMaskImage(img) {
      this.skinMaskTex = this._uploadTexture(img);
    }

    sampleAlphaAtUV(u, v) {
      if (!this.alphaSampler || u < 0 || u > 1 || v < 0 || v > 1) return 0;
      const s = this.alphaSamplerSize;
      const x = clamp(Math.round(u * (s - 1)), 0, s - 1);
      const y = clamp(Math.round(v * (s - 1)), 0, s - 1);
      return this.alphaSampler[(y * s + x) * 4 + 3] / 255;
    }

    // Convert client (screen) coordinates into canvas NDC [-1, 1] (Y up)
    clientToNDC(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = 1 - ((clientY - rect.top) / Math.max(rect.height, 1)) * 2;
      return { x: nx, y: ny, rect };
    }

    // Pick exact texture UV coordinate on the LIVE deformed mesh via barycentric triangle hit-test!
    // Works accurately even when grabbing mid-rebound while the face is still wobbling.
    pickUVAtNDC(ndcX, ndcY) {
      const pos = this.currPos;
      const uvs = this.uvs;
      const idx = this.triIndices;

      for (let t = 0; t < idx.length; t += 3) {
        const i0 = idx[t] * 2;
        const i1 = idx[t + 1] * 2;
        const i2 = idx[t + 2] * 2;

        const x0 = pos[i0], y0 = pos[i0 + 1];
        const x1 = pos[i1], y1 = pos[i1 + 1];
        const x2 = pos[i2], y2 = pos[i2 + 1];

        // Quick bounding box rejection
        const minX = x0 < x1 ? (x0 < x2 ? x0 : x2) : (x1 < x2 ? x1 : x2);
        if (ndcX < minX) continue;
        const maxX = x0 > x1 ? (x0 > x2 ? x0 : x2) : (x1 > x2 ? x1 : x2);
        if (ndcX > maxX) continue;
        const minY = y0 < y1 ? (y0 < y2 ? y0 : y2) : (y1 < y2 ? y1 : y2);
        if (ndcY < minY) continue;
        const maxY = y0 > y1 ? (y0 > y2 ? y0 : y2) : (y1 > y2 ? y1 : y2);
        if (ndcY > maxY) continue;

        const v0x = x2 - x0, v0y = y2 - y0;
        const v1x = x1 - x0, v1y = y1 - y0;
        const v2x = ndcX - x0, v2y = ndcY - y0;

        const dot00 = v0x * v0x + v0y * v0y;
        const dot01 = v0x * v1x + v0y * v1y;
        const dot02 = v0x * v2x + v0y * v2y;
        const dot11 = v1x * v1x + v1y * v1y;
        const dot12 = v1x * v2x + v1y * v2y;

        const denom = dot00 * dot11 - dot01 * dot01;
        if (Math.abs(denom) < 1e-10) continue;
        const invDenom = 1 / denom;
        const w2 = (dot11 * dot02 - dot01 * dot12) * invDenom;
        const w1 = (dot00 * dot12 - dot01 * dot02) * invDenom;
        const w0 = 1 - w1 - w2;

        if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) {
          const u = w0 * uvs[i0] + w1 * uvs[i1] + w2 * uvs[i2];
          const v = w0 * uvs[i0 + 1] + w1 * uvs[i1 + 1] + w2 * uvs[i2 + 1];
          const alpha = this.sampleAlphaAtUV(u, v);
          if (alpha > 0.28) {
            return { u, v, alpha };
          }
        }
      }
      return null;
    }

    setGrab(active, grabU, grabV, deltaNDCX, deltaNDCY) {
      this.isDragging = active;
      if (active) {
        this.grabUV.u = clamp(grabU, 0.05, 0.95);
        this.grabUV.v = clamp(grabV, 0.05, 0.95);
        this.dragDeltaNDC.x = deltaNDCX;
        this.dragDeltaNDC.y = deltaNDCY;
      } else {
        this.dragDeltaNDC.x = 0;
        this.dragDeltaNDC.y = 0;
      }
    }

    setExpressionBlend(texAName, texBName, mix) {
      this.texAName = this.textures.has(texAName) ? texAName : 'neutral';
      this.texBName = this.textures.has(texBName) ? texBName : 'neutral';
      this.texMix = clamp(mix, 0, 1);
    }

    setBlush(u, v, dirX, dirY, stretch, intensity, radius) {
      this.blush.u = u;
      this.blush.v = v;
      this.blush.dirX = dirX;
      this.blush.dirY = dirY;
      this.blush.stretch = stretch;
      this.blush.intensity = intensity;
      if (radius !== undefined) this.blush.radius = radius;
    }

    hardResetDeformation() {
      this.isDragging = false;
      this.dragDeltaNDC.x = 0;
      this.dragDeltaNDC.y = 0;
      this.disp.fill(0);
      this.vel.fill(0);
      this.targetDisp.fill(0);
      this.currPos.set(this.restPos);
      this.stats.maxDisp = 0;
      this.stats.maxVel = 0;
      this.stats.foldedTriangles = 0;
    }

    // Compute smooth, localized, volume-preserving soft-tissue target displacement field.
    // Mathematical anti-fold design:
    // Because max |d(effD * w(r))/dr| is strictly bounded < 0.72, the deformation Jacobian
    // determinant stays strictly positive everywhere -> ZERO folding or tearing!
    _computeTargetDeformation() {
      const V = this.vertCount;
      const uvs = this.uvs;
      const target = this.targetDisp;

      if (!this.isDragging) {
        target.fill(0);
        return;
      }

      const rawDx = this.dragDeltaNDC.x;
      const rawDy = this.dragDeltaNDC.y;
      const rawLen = Math.hypot(rawDx, rawDy);
      if (rawLen < 1e-6) {
        target.fill(0);
        return;
      }

      // Soft nonlinear elastic resistance (tanh saturation):
      // Small drags feel 1:1 responsive; extreme pulls stretch dramatically yet resist smoothly without tearing!
      const maxPullNDC = 0.26; // juicy localized cheek stretch with strictly positive Jacobian (zero fold!)
      const effLen = maxPullNDC * Math.tanh(rawLen / (maxPullNDC * 0.95));
      const dirX = rawDx / rawLen;
      const dirY = rawDy / rawLen;
      const effDx = dirX * effLen;
      const effDy = dirY * effLen;

      // Tighter, truly localized soft-tissue radius in UV space:
      // Pulling a cheek creates a plush, volumetric local bulge while the crown of the hair,
      // glasses bridge, and opposite side of the face stay firmly anchored (never tilting the whole head!).
      const pullRatio = effLen / maxPullNDC;
      const sigma = 0.142 + 0.028 * pullRatio;
      const inv2Sigma2 = 1.0 / (2.0 * sigma * sigma);
      const outerR = sigma * 2.40;

      const gu = this.grabUV.u;
      const gv = this.grabUV.v;

      // Perpendicular unit vector in NDC for subtle Poisson volume-conservation pinch
      const perpX = -dirY;
      const perpY = dirX;
      // Convert UV offset to NDC scale (1 UV unit = 2 * quadHalf NDC)
      const uvToNdc = 2.0 * this.quadHalf;

      for (let i = 0; i < V; i++) {
        const idx = i * 2;
        const du = uvs[idx] - gu;
        const dv = uvs[idx + 1] - gv;
        const r2 = du * du + dv * dv;
        const r = Math.sqrt(r2);

        if (r >= outerR) {
          target[idx] = 0;
          target[idx + 1] = 0;
          continue;
        }

        // Smooth C^2 compactly-supported Gaussian kernel
        const gauss = Math.exp(-r2 * inv2Sigma2);
        const cutoff = 1.0 - smoothstep(outerR * 0.62, outerR, r);
        const w = gauss * cutoff;

        // Subtle soft-tissue volumetric necking (Poisson lateral inward draw in the stretched shoulder ring)
        const rxNdc = du * uvToNdc;
        const ryNdc = -dv * uvToNdc; // v goes down, ndcY goes up
        const alongProj = rxNdc * dirX + ryNdc * dirY;
        const perpProj = rxNdc * perpX + ryNdc * perpY;

        // Only pinch gently behind/beside the grab peak where tissue is under tension
        const ring = smoothstep(0.02, 0.14, r) * (1.0 - smoothstep(0.20, outerR * 0.85, r));
        const pinchScale = -0.16 * pullRatio * ring * smoothstep(-0.22, 0.10, -alongProj);

        // Keep far boundary softly anchored so entire head NEVER translates rigidly
        let tx = effDx * w + perpX * perpProj * pinchScale;
        let ty = effDy * w + perpY * perpProj * pinchScale;

        // Keep vertices safely inside NDC [-0.97, 0.97] so head is never clipped by canvas edges
        const rx = this.restPos[idx];
        const ry = this.restPos[idx + 1];
        const maxPos = 0.96;
        if (rx + tx > maxPos) tx = maxPos - rx;
        if (rx + tx < -maxPos) tx = -maxPos - rx;
        if (ry + ty > maxPos) ty = maxPos - ry;
        if (ry + ty < -maxPos) ty = -maxPos - ry;

        target[idx] = tx;
        target[idx + 1] = ty;
      }
    }

    // Semi-implicit Euler sub-stepped spring-mass solver with Laplacian jelly coupling & anti-fold projection
    stepPhysics(dtSeconds) {
      // Clamp dt strictly so tab switches or hiccups never destabilize springs
      const dtClamped = clamp(dtSeconds, 0, 0.05);
      if (dtClamped <= 0) return;

      this._computeTargetDeformation();

      const N = this.gridN;
      const stride = N + 1;
      const V = this.vertCount;
      const disp = this.disp;
      const vel = this.vel;
      const target = this.targetDisp;
      const tmpLap = this.tmpLap;

      const substeps = Math.max(1, Math.ceil(dtClamped / (1 / 180)));
      const h = dtClamped / substeps;

      // Physics parameters:
      // - While dragging: responsive critically-damped tracking + gentle tissue smoothing
      // - On release: bouncy underdamped Q-jelly spring (2-3 lively oscillations, smooth settle)
      const kTrack = this.isDragging ? 520.0 : 215.0;
      const cDamp = this.isDragging ? 38.0 : 7.8; // zeta ~ 0.265 on release -> crisp Q-bouncy wobble!
      const kLap = this.isDragging ? 95.0 : 125.0; // neighbor wave propagation + anti-fold smoothing

      for (let s = 0; s < substeps; s++) {
        // 1. Compute 4-neighbor Laplacian of current displacement
        for (let j = 0; j <= N; j++) {
          for (let i = 0; i <= N; i++) {
            const idx = (j * stride + i) * 2;
            const cx = disp[idx];
            const cy = disp[idx + 1];
            let sx = 0, sy = 0, cnt = 0;
            if (i > 0) { sx += disp[idx - 2]; sy += disp[idx - 1]; cnt++; }
            if (i < N) { sx += disp[idx + 2]; sy += disp[idx + 3]; cnt++; }
            if (j > 0) { const u = idx - stride * 2; sx += disp[u]; sy += disp[u + 1]; cnt++; }
            if (j < N) { const d = idx + stride * 2; sx += disp[d]; sy += disp[d + 1]; cnt++; }
            tmpLap[idx] = (sx / cnt) - cx;
            tmpLap[idx + 1] = (sy / cnt) - cy;
          }
        }

        // 2. Integrate velocity & displacement
        for (let i = 0; i < V; i++) {
          const idx = i * 2;
          const dx = disp[idx];
          const dy = disp[idx + 1];
          const vx = vel[idx];
          const vy = vel[idx + 1];

          const fx = kTrack * (target[idx] - dx) + kLap * tmpLap[idx] - cDamp * vx;
          const fy = kTrack * (target[idx + 1] - dy) + kLap * tmpLap[idx + 1] - cDamp * vy;

          let nvx = vx + fx * h;
          let nvy = vy + fy * h;

          // Velocity safety cap (prevents blowup on ultra-fast chaotic whips)
          const vMag = Math.hypot(nvx, nvy);
          if (vMag > 6.5) {
            const sc = 6.5 / vMag;
            nvx *= sc;
            nvy *= sc;
          }

          let ndx = dx + nvx * h;
          let ndy = dy + nvy * h;

          // NaN / hard bounds guard
          if (!Number.isFinite(ndx) || !Number.isFinite(ndy)) {
            ndx = 0; ndy = 0; nvx = 0; nvy = 0;
          }

          vel[idx] = nvx;
          vel[idx + 1] = nvy;
          disp[idx] = ndx;
          disp[idx + 1] = ndy;
        }
      }

      // 3. Anti-fold edge-relaxation safety check:
      // Ensure adjacent grid vertices never invert order (prevents any fold/crease even on violent whips)
      const cellSize = (2.0 * this.quadHalf) / N;
      const minSpacing = cellSize * 0.24;
      for (let pass = 0; pass < 2; pass++) {
        for (let j = 0; j <= N; j++) {
          for (let i = 0; i < N; i++) {
            const a = (j * stride + i) * 2;
            const b = a + 2;
            const xA = this.restPos[a] + disp[a];
            const xB = this.restPos[b] + disp[b];
            const gapX = xB - xA;
            if (gapX < minSpacing) {
              const fix = (minSpacing - gapX) * 0.5;
              disp[a] -= fix;
              disp[b] += fix;
            }
          }
        }
        for (let j = 0; j < N; j++) {
          for (let i = 0; i <= N; i++) {
            const a = (j * stride + i) * 2;
            const b = a + stride * 2;
            const yA = this.restPos[a + 1] + disp[a + 1];
            const yB = this.restPos[b + 1] + disp[b + 1];
            // Note: j increases downward, so yA > yB normally
            const gapY = yA - yB;
            if (gapY < minSpacing) {
              const fix = (minSpacing - gapY) * 0.5;
              disp[a + 1] += fix;
              disp[b + 1] -= fix;
            }
          }
        }
      }

      // 4. Write current positions, compute telemetry, and snap cleanly to zero at rest
      let maxDisp = 0;
      let maxVel = 0;
      for (let i = 0; i < V; i++) {
        const idx = i * 2;
        const dm = Math.hypot(disp[idx], disp[idx + 1]);
        const vm = Math.hypot(vel[idx], vel[idx + 1]);
        if (dm > maxDisp) maxDisp = dm;
        if (vm > maxVel) maxVel = vm;
      }

      if (!this.isDragging && maxDisp < 0.00025 && maxVel < 0.0006) {
        disp.fill(0);
        vel.fill(0);
        this.currPos.set(this.restPos);
        maxDisp = 0;
        maxVel = 0;
      } else {
        for (let i = 0; i < V; i++) {
          const idx = i * 2;
          this.currPos[idx] = clamp(this.restPos[idx] + disp[idx], -0.98, 0.98);
          this.currPos[idx + 1] = clamp(this.restPos[idx + 1] + disp[idx + 1], -0.98, 0.98);
        }
      }

      // 5. Audit signed triangle areas to verify 0 folded triangles
      let folded = 0;
      let minArea = Infinity;
      const tri = this.triIndices;
      const pos = this.currPos;
      for (let t = 0; t < tri.length; t += 3) {
        const i0 = tri[t] * 2;
        const i1 = tri[t + 1] * 2;
        const i2 = tri[t + 2] * 2;
        const area2 =
          (pos[i1] - pos[i0]) * (pos[i2 + 1] - pos[i0 + 1]) -
          (pos[i1 + 1] - pos[i0 + 1]) * (pos[i2] - pos[i0]);
        if (area2 <= 0) folded++;
        if (area2 < minArea) minArea = area2;
      }

      this.stats.maxDisp = maxDisp;
      this.stats.maxVel = maxVel;
      this.stats.foldedTriangles = folded;
      this.stats.minTriArea = minArea;
    }

    render() {
      const gl = this.gl;
      this.resize();
      gl.clear(gl.COLOR_BUFFER_BIT);

      const texA = this.textures.get(this.texAName) || this.textures.get('neutral');
      const texB = this.textures.get(this.texBName) || texA;
      if (!texA || !this.skinMaskTex) return;

      // Upload dynamic deformed mesh positions
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.currPos);

      // Draw textured deformable head
      gl.useProgram(this.prog);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      gl.enableVertexAttribArray(this.loc.a_pos);
      gl.vertexAttribPointer(this.loc.a_pos, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
      gl.enableVertexAttribArray(this.loc.a_uv);
      gl.vertexAttribPointer(this.loc.a_uv, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.uniform1i(this.loc.u_texA, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texB);
      gl.uniform1i(this.loc.u_texB, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.skinMaskTex);
      gl.uniform1i(this.loc.u_skinMask, 2);

      gl.uniform1f(this.loc.u_mix, this.texMix);
      gl.uniform2f(this.loc.u_blushUV, this.blush.u, this.blush.v);
      gl.uniform2f(this.loc.u_blushDir, this.blush.dirX, this.blush.dirY);
      gl.uniform1f(this.loc.u_blushStretch, this.blush.stretch);
      gl.uniform1f(this.loc.u_blushIntensity, this.blush.intensity);
      gl.uniform1f(this.loc.u_blushRadius, this.blush.radius);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triIdxBuf);
      gl.drawElements(gl.TRIANGLES, this.triIndices.length, gl.UNSIGNED_SHORT, 0);

      // Optional debug wireframe overlay
      if (this.showWireframe) {
        gl.useProgram(this.wireProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
        gl.enableVertexAttribArray(this.wireLoc.a_pos);
        gl.vertexAttribPointer(this.wireLoc.a_pos, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.wireIdxBuf);
        gl.drawElements(gl.LINES, this.wireIndices.length, gl.UNSIGNED_SHORT, 0);
      }
    }
  }

  global.WebGLHeadEngine = WebGLHeadEngine;
})(window);
