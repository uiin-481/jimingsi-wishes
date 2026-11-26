(function (global) {
  'use strict';

  const T = global.THREE;
  const COMP_TYPES = {
    5120: Int8Array,
    5121: Uint8Array,
    5122: Int16Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array
  };
  const TYPE_COUNTS = {
    SCALAR: 1,
    VEC2: 2,
    VEC3: 3,
    VEC4: 4,
    MAT4: 16
  };
  const WRAP_MODES = {
    33071: T ? T.ClampToEdgeWrapping : 1001,
    33648: T ? T.MirroredRepeatWrapping : 1002,
    10497: T ? T.RepeatWrapping : 1000
  };

  function fetchUrlViaXHR(url, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new global.XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.timeout = 22000;

      xhr.onprogress = (e) => {
        if (typeof onProgress !== 'function') return;
        const total = e && e.lengthComputable ? Number(e.total) || 0 : 0;
        const loaded = (e && Number(e.loaded)) || 0;
        const ratio = total > 0 ? Math.min(0.99, loaded / total) : Math.min(0.95, loaded / 2330000);
        onProgress(ratio, loaded, total);
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300 && xhr.response) {
          if (typeof onProgress === 'function') {
            onProgress(1, xhr.response.byteLength, xhr.response.byteLength);
          }
          resolve(xhr.response);
        } else {
          reject(new Error('加载 3D 模型失败: HTTP ' + xhr.status));
        }
      };
      xhr.onerror = () => reject(new Error('加载 3D 模型失败: 网络连接错误'));
      xhr.ontimeout = () => reject(new Error('加载 3D 模型超时'));
      xhr.onabort = () => reject(new Error('加载 3D 模型已取消'));
      xhr.send();
    });
  }

  async function toArrayBuffer(input, onProgress) {
    if (input instanceof ArrayBuffer) {
      if (typeof onProgress === 'function') onProgress(1, input.byteLength, input.byteLength);
      return input;
    }
    if (ArrayBuffer.isView(input)) {
      const ab = input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
      if (typeof onProgress === 'function') onProgress(1, ab.byteLength, ab.byteLength);
      return ab;
    }
    if (typeof input === 'string') {
      if (typeof global.XMLHttpRequest === 'function') {
        return await fetchUrlViaXHR(input, onProgress);
      }

      const ctrl = typeof global.AbortController === 'function' ? new global.AbortController() : null;
      const timeoutId = ctrl ? global.setTimeout(() => ctrl.abort(), 22000) : 0;
      try {
        const resp = await fetch(input, ctrl ? { signal: ctrl.signal } : undefined);
        if (!resp.ok) {
          throw new Error('加载 3D 模型失败: HTTP ' + resp.status);
        }
        const total = Number(resp.headers && resp.headers.get('Content-Length')) || 0;
        if (resp.body && typeof resp.body.getReader === 'function') {
          const reader = resp.body.getReader();
          const chunks = [];
          let loaded = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              loaded += value.byteLength;
              if (typeof onProgress === 'function') {
                const ratio = total > 0 ? Math.min(1, loaded / total) : Math.min(0.95, loaded / 2330000);
                onProgress(ratio, loaded, total);
              }
            }
          }
          const merged = new Uint8Array(loaded);
          let offset = 0;
          for (let i = 0; i < chunks.length; i++) {
            merged.set(chunks[i], offset);
            offset += chunks[i].byteLength;
          }
          if (typeof onProgress === 'function') onProgress(1, loaded, total || loaded);
          return merged.buffer;
        }
        const ab = await resp.arrayBuffer();
        if (typeof onProgress === 'function') onProgress(1, ab.byteLength, ab.byteLength);
        return ab;
      } finally {
        if (timeoutId) global.clearTimeout(timeoutId);
      }
    }
    if (input && typeof input.arrayBuffer === 'function') {
      const ab = await input.arrayBuffer();
      if (typeof onProgress === 'function') onProgress(1, ab.byteLength, ab.byteLength);
      return ab;
    }
    throw new Error('不支持的 GLB 输入格式');
  }

  async function loadGLB(input, onProgress) {
    if (!T) throw new Error('Three.js 未加载');
    const buf = await toArrayBuffer(input, onProgress);
    const dv = new DataView(buf);
    if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) {
      throw new Error('仅支持标准 glTF 2.0 二进制 (.glb) 文件');
    }

    let offset = 12;
    let doc = null;
    let bin = null;
    while (offset + 8 <= buf.byteLength) {
      const chunkLen = dv.getUint32(offset, true);
      const chunkType = dv.getUint32(offset + 4, true);
      offset += 8;
      if (offset + chunkLen > buf.byteLength) {
        throw new Error('GLB 分块长度损坏');
      }
      if (chunkType === 0x4e4f534a) {
        doc = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(buf, offset, chunkLen)));
      } else if (chunkType === 0x004e4942) {
        bin = new Uint8Array(buf, offset, chunkLen);
      }
      offset += chunkLen;
    }

    if (!doc || !bin) {
      throw new Error('GLB 缺少 JSON 或二进制网格数据');
    }
    if (doc.extensionsRequired && doc.extensionsRequired.length > 0) {
      throw new Error('模型包含未支持的必需扩展: ' + doc.extensionsRequired.join(', '));
    }

    const bufferViews = doc.bufferViews || [];
    const accessors = doc.accessors || [];

    function readAttribute(accIdx) {
      const acc = accessors[accIdx];
      if (!acc || acc.sparse) throw new Error('暂不支持稀疏 accessor');
      const view = bufferViews[acc.bufferView];
      const TypedArr = COMP_TYPES[acc.componentType];
      const itemCount = TYPE_COUNTS[acc.type];
      if (!view || !TypedArr || !itemCount) {
        throw new Error('顶点数据格式无效');
      }

      const bpe = TypedArr.BYTES_PER_ELEMENT;
      const stride = view.byteStride || bpe * itemCount;
      const viewOffset = bin.byteOffset + (view.byteOffset || 0);
      const accOffset = acc.byteOffset || 0;
      const startByte = viewOffset + accOffset;

      // 若未按元素字节对齐，则拷贝出一份对齐缓冲区
      if (startByte % bpe !== 0 || stride % bpe !== 0) {
        const out = new TypedArr(acc.count * itemCount);
        const raw = new Uint8Array(out.buffer);
        const elemBytes = bpe * itemCount;
        for (let i = 0; i < acc.count; i++) {
          const srcPos = startByte + i * stride;
          raw.set(new Uint8Array(bin.buffer, srcPos, elemBytes), i * elemBytes);
        }
        return new T.BufferAttribute(out, itemCount, !!acc.normalized);
      }

      if (stride === bpe * itemCount) {
        const arr = new TypedArr(bin.buffer, startByte, acc.count * itemCount);
        return new T.BufferAttribute(arr, itemCount, !!acc.normalized);
      }

      const fullArr = new TypedArr(bin.buffer, viewOffset, Math.floor(view.byteLength / bpe));
      const ib = new T.InterleavedBuffer(fullArr, stride / bpe);
      return new T.InterleavedBufferAttribute(ib, itemCount, accOffset / bpe, !!acc.normalized);
    }

    // 解析内嵌图片并等待全部纹理图像加载完成（附带超时保护防 WebView 卡死）
    const imagePromises = (doc.images || []).map((imgDef) => {
      return new Promise((resolve) => {
        if (!imgDef) {
          resolve(null);
          return;
        }
        let srcUrl = imgDef.uri || '';
        let createdBlob = false;
        if (!srcUrl && imgDef.bufferView !== undefined) {
          const bv = bufferViews[imgDef.bufferView];
          if (bv) {
            const bytes = new Uint8Array(
              bin.buffer,
              bin.byteOffset + (bv.byteOffset || 0),
              bv.byteLength
            );
            srcUrl = URL.createObjectURL(
              new Blob([bytes], { type: imgDef.mimeType || 'image/png' })
            );
            createdBlob = true;
          }
        }
        if (!srcUrl) {
          resolve(null);
          return;
        }
        let settled = false;
        const done = (val) => {
          if (settled) return;
          settled = true;
          global.clearTimeout(timer);
          if (createdBlob) URL.revokeObjectURL(srcUrl);
          resolve(val);
        };
        const timer = global.setTimeout(() => done(null), 6000);
        const imgEl = new Image();
        imgEl.onload = () => {
          const tex = new T.Texture(imgEl);
          tex.flipY = false;
          tex.needsUpdate = true;
          done(tex);
        };
        imgEl.onerror = () => done(null);
        imgEl.src = srcUrl;
      });
    });

    const loadedImages = await Promise.all(imagePromises);
    const samplers = doc.samplers || [];
    const textures = (doc.textures || []).map((tDef) => {
      const baseTex = loadedImages[tDef.source];
      if (!baseTex) return null;
      const tex = baseTex.clone();
      tex.needsUpdate = true;
      const samp = tDef.sampler !== undefined ? samplers[tDef.sampler] : null;
      tex.wrapS = (samp && WRAP_MODES[samp.wrapS]) || T.RepeatWrapping;
      tex.wrapT = (samp && WRAP_MODES[samp.wrapT]) || T.RepeatWrapping;
      return tex;
    });

    function getTex(info, isSRGB) {
      if (!info || info.index === undefined) return null;
      const t = textures[info.index];
      if (!t) return null;
      if (isSRGB) {
        const srgbTex = t.clone();
        srgbTex.encoding = T.sRGBEncoding;
        srgbTex.needsUpdate = true;
        return srgbTex;
      }
      return t;
    }

    const materials = (doc.materials || []).map((m) => {
      const pbr = m.pbrMetallicRoughness || {};
      const c = pbr.baseColorFactor || [1, 1, 1, 1];
      const mat = new T.MeshStandardMaterial({
        color: new T.Color(c[0], c[1], c[2]),
        roughness: pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 1.0,
        metalness: pbr.metallicFactor !== undefined ? pbr.metallicFactor : 1.0,
        transparent: m.alphaMode === 'BLEND' || c[3] < 1,
        opacity: c[3],
        side: m.doubleSided ? T.DoubleSide : T.FrontSide
      });

      const baseMap = getTex(pbr.baseColorTexture, true);
      if (baseMap) mat.map = baseMap;

      const mrMap = getTex(pbr.metallicRoughnessTexture, false);
      if (mrMap) {
        mat.roughnessMap = mrMap;
        mat.metalnessMap = mrMap;
      }

      const normMap = getTex(m.normalTexture, false);
      if (normMap) {
        mat.normalMap = normMap;
        if (m.normalTexture && m.normalTexture.scale !== undefined) {
          mat.normalScale.set(m.normalTexture.scale, m.normalTexture.scale);
        }
      }

      const occMap = getTex(m.occlusionTexture, false);
      if (occMap) {
        mat.aoMap = occMap;
      }

      const emMap = getTex(m.emissiveTexture, true);
      if (emMap) {
        mat.emissiveMap = emMap;
      }
      if (m.emissiveFactor) {
        mat.emissive.setRGB(m.emissiveFactor[0], m.emissiveFactor[1], m.emissiveFactor[2]);
      }
      if (m.alphaMode === 'MASK') {
        mat.alphaTest = m.alphaCutoff !== undefined ? m.alphaCutoff : 0.5;
      }
      return mat;
    });

    const fallbackMat = new T.MeshStandardMaterial({ color: 0xd8c3a2, roughness: 0.72, metalness: 0.08 });

    const meshes = (doc.meshes || []).map((meshDef) => {
      return (meshDef.primitives || []).map((prim) => {
        const geo = new T.BufferGeometry();
        const attrs = prim.attributes || {};
        if (attrs.POSITION === undefined) {
          throw new Error('模型图元缺少 POSITION 数据');
        }
        geo.setAttribute('position', readAttribute(attrs.POSITION));
        if (attrs.NORMAL !== undefined) {
          geo.setAttribute('normal', readAttribute(attrs.NORMAL));
        }
        if (attrs.TEXCOORD_0 !== undefined) {
          geo.setAttribute('uv', readAttribute(attrs.TEXCOORD_0));
        }
        if (prim.indices !== undefined) {
          geo.setIndex(readAttribute(prim.indices));
        }
        if (attrs.NORMAL === undefined) {
          geo.computeVertexNormals();
        }
        const mat = prim.material !== undefined ? materials[prim.material] || fallbackMat : fallbackMat;
        const mesh = new T.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (prim.mode !== undefined && prim.mode !== 4) {
          mesh.visible = false;
        }
        return mesh;
      });
    });

    const nodes = (doc.nodes || []).map((n) => {
      const g = new T.Group();
      g.name = n.name || '';
      if (n.matrix) {
        g.applyMatrix4(new T.Matrix4().fromArray(n.matrix));
      } else {
        if (n.translation) g.position.fromArray(n.translation);
        if (n.rotation) g.quaternion.fromArray(n.rotation);
        if (n.scale) g.scale.fromArray(n.scale);
      }
      if (n.mesh !== undefined && meshes[n.mesh]) {
        meshes[n.mesh].forEach((m) => g.add(m));
      }
      return g;
    });

    (doc.nodes || []).forEach((n, idx) => {
      (n.children || []).forEach((childIdx) => {
        if (nodes[childIdx]) nodes[idx].add(nodes[childIdx]);
      });
    });

    const root = new T.Group();
    const sceneDef = doc.scenes && doc.scenes[doc.scene !== undefined ? doc.scene : 0];
    const hasParent = new Set((doc.nodes || []).flatMap((n) => n.children || []));
    const rootIndices =
      (sceneDef && sceneDef.nodes) ||
      nodes.map((_, i) => i).filter((i) => !hasParent.has(i));
    rootIndices.forEach((i) => {
      if (nodes[i]) root.add(nodes[i]);
    });

    return root;
  }

  global.JimingGLBLoader = {
    load: loadGLB
  };
})(window);
