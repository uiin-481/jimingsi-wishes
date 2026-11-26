(function (global) {
  'use strict';

  class JimingPagodaScene {
    constructor(containerEl, options) {
      this.container = containerEl;
      this.options = options || {};
      this.THREE = global.THREE;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.pagodaGroup = null;
      this.proceduralGroup = null;
      this.glbGroup = null;
      this.tierFXGroup = null;
      this.courtyardHeroGroup = null;

      this.tiers = [];
      this.tierEffects = [];
      this.cornerBells = [];
      this.lanternTassels = [];
      this.incenseSmoke = [];
      this.treeCrowns = [];
      this.skyClouds = [];
      this.ignitionSparks = [];
      this.sparkPoints = null;
      this.sparkGeo = null;
      this.starField = null;
      this.tierPickMesh = null;

      this.pagodaLowerLight = null;
      this.pagodaUpperLight = null;
      this.courtyardLight = null;
      this.leftSakuraLight = null;
      this.rightSakuraLight = null;
      this.spireOrb = null;
      this.spireBeam = null;
      this.goldDust = null;
      this.sakuraPetals = null;
      this.skyLanterns = [];
      this.wishLanterns = [];
      this.skyLanternActive = false;

      this.towerCenterX = 0;
      this.towerCenterZ = 0;
      this.hasLoadedGlb = false;
      this.glbFadeProgress = 1;
      this.isFadingInGlb = false;

      this.litMaxTier = 0;
      this.targetCamY = 5.4;
      this.targetCamZ = 16.2;
      this.targetLookY = 4.6;
      this.currentCamY = 5.4;
      this.currentCamZ = 16.2;
      this.currentLookY = 4.6;

      this.autoYaw = 0;
      this.autoRotatePaused = false;
      this.lastInteractAt = -10;
      this.userYawOffset = 0;
      this.targetYawOffset = 0;
      this.userPitchOffset = 0;
      this.targetPitchOffset = 0;
      this.userZoomOffset = 0;
      this.targetZoomOffset = 0;

      this.isDragging = false;
      this.dragStartX = 0;
      this.dragStartY = 0;
      this.dragStartYaw = 0;
      this.dragStartPitch = 0;
      this.activePointers = new Map();
      this.prevPinchDist = 0;
      this.wasMultiTouch = false;

      this.raycaster = this.THREE ? new this.THREE.Raycaster() : null;
      this.stageMode = 'bell';
      this.clock = null;
      this.rafId = 0;
      this.disposed = false;
      this.onTierSelect = null;

      if (this.THREE && this.container) {
        this._init();
      }
    }

    _createGlowTexture(innerColor, midColor, outerColor) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0, innerColor || 'rgba(255, 244, 200, 1)');
      grad.addColorStop(0.35, midColor || 'rgba(242, 188, 92, 0.55)');
      grad.addColorStop(1, outerColor || 'rgba(180, 50, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      return new this.THREE.CanvasTexture(canvas);
    }

    _init() {
      const THREE = this.THREE;
      const w = this.container.clientWidth || global.innerWidth;
      const h = this.container.clientHeight || global.innerHeight;
      const isMobile =
        w < 760 ||
        Boolean(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);

      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: !isMobile,
          alpha: true,
          powerPreference: isMobile ? 'default' : 'high-performance'
        });
      } catch (err) {
        console.warn('[JimingPagodaScene] WebGL unavailable:', err);
        if (typeof this.options.onStatus === 'function') {
          this.options.onStatus('fallback', err);
        }
        return;
      }

      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2));
      this.renderer.setSize(w, h);
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.18;
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x1b0405, 0.017);

      this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 140);
      this.camera.position.set(0, this.currentCamY, this.currentCamZ);

      this.clock = new THREE.Clock();

      this.pagodaGroup = new THREE.Group();
      this.scene.add(this.pagodaGroup);

      this._setupLights();
      this._buildMoonBackdrop();
      this._buildDistantMountains();
      this._buildProceduralFallback();
      this._buildTierLightFX();
      this._buildCourtyardHeroDetails();
      this._buildParticles();
      this._buildSkyLanternPool();
      this._bindEvents();

      this.setStageMode('bell');
      this._animate();

      if (this.options.glbSrc !== null) {
        const targetSrc = this.options.glbSrc || 'assets/models/jiming-temple.glb';
        global.setTimeout(() => {
          if (!this.disposed) this.loadModel(targetSrc);
        }, 80);
      }
    }

    _setupLights() {
      const THREE = this.THREE;

      // 柔和古寺月光环境底光，让红柱黄墙黛瓦绿树皆清晰可见
      const ambient = new THREE.AmbientLight(0xffe7cd, 0.78);
      this.scene.add(ambient);

      const hemi = new THREE.HemisphereLight(0xffe4b8, 0x45120f, 0.9);
      this.scene.add(hemi);

      // 主光：暖金色斜前侧光照，展现屋檐瓦垄与浮雕法线细节
      const keyLight = new THREE.DirectionalLight(0xffe3b3, 1.48);
      keyLight.position.set(8, 15, 11);
      this.scene.add(keyLight);

      // 辅光：左侧轻补光避免暗部死黑
      const fillLight = new THREE.DirectionalLight(0xffc98b, 0.55);
      fillLight.position.set(-9, 8, 7);
      this.scene.add(fillLight);

      // 朱砂红背轮廓光，强化夜晚庙宇剪影氛围
      const rimLight = new THREE.DirectionalLight(0xd95638, 0.72);
      rimLight.position.set(-7, 10, -11);
      this.scene.add(rimLight);
    }

    _createMoonTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);

      ctx.save();
      ctx.beginPath();
      ctx.arc(128, 128, 118, 0, Math.PI * 2);
      ctx.clip();

      const grad = ctx.createRadialGradient(104, 102, 12, 128, 128, 122);
      grad.addColorStop(0, '#fffdf2');
      grad.addColorStop(0.55, '#fce9be');
      grad.addColorStop(0.88, '#e8c481');
      grad.addColorStop(1, '#c8954d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // 细腻月海阴影纹理
      const maria = [
        [96, 88, 34, 24, -0.35],
        [148, 104, 28, 20, 0.25],
        [114, 148, 40, 22, 0.15],
        [164, 152, 22, 16, -0.2],
        [78, 134, 20, 14, 0.4]
      ];
      ctx.fillStyle = 'rgba(176, 132, 74, 0.14)';
      maria.forEach(([x, y, rx, ry, rot]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      const tex = new this.THREE.CanvasTexture(canvas);
      tex.encoding = this.THREE.sRGBEncoding;
      return tex;
    }

    _buildMoonBackdrop() {
      const THREE = this.THREE;
      const moonTex = this._createGlowTexture(
        'rgba(255, 244, 210, 0.95)',
        'rgba(235, 165, 78, 0.25)',
        'rgba(45, 8, 8, 0)'
      );
      const moonHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: moonTex,
          transparent: true,
          opacity: 0.48,
          depthWrite: false
        })
      );
      moonHalo.position.set(4.8, 11.4, -17.5);
      moonHalo.scale.set(16, 16, 1);
      this.scene.add(moonHalo);

      const moonDiscTex = this._createMoonTexture();
      const moonCore = new THREE.Mesh(
        new THREE.CircleGeometry(1.38, 36),
        new THREE.MeshBasicMaterial({
          map: moonDiscTex,
          transparent: true,
          opacity: 0.88,
          fog: false
        })
      );
      moonCore.position.set(4.8, 11.4, -17.8);
      this.scene.add(moonCore);

      // 层次夜空星穹
      const starCount = 240;
      const starPos = new Float32Array(starCount * 3);
      const starCol = new Float32Array(starCount * 3);
      const rand = this._createSeededRandom(20261126);
      const palette = [
        new THREE.Color(0xfff5d6),
        new THREE.Color(0xffe0a3),
        new THREE.Color(0xffd6de),
        new THREE.Color(0xf8eee0)
      ];
      for (let i = 0; i < starCount; i++) {
        const theta = rand() * Math.PI * 2;
        const r = 34 + rand() * 20;
        starPos[i * 3] = Math.cos(theta) * r;
        starPos[i * 3 + 1] = 2.0 + rand() * 32;
        starPos[i * 3 + 2] = Math.sin(theta) * r;
        const col = palette[Math.floor(rand() * palette.length)];
        starCol[i * 3] = col.r;
        starCol[i * 3 + 1] = col.g;
        starCol[i * 3 + 2] = col.b;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
      const starTex = this._createGlowTexture(
        'rgba(255, 250, 235, 1)',
        'rgba(255, 224, 156, 0.4)',
        'rgba(255, 224, 156, 0)'
      );
      this.starField = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          size: 0.42,
          map: starTex,
          vertexColors: true,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false
        })
      );
      this.scene.add(this.starField);
    }

    _buildDistantMountains() {
      const THREE = this.THREE;
      const layers = [
        { radius: 26.5, height: 6.4, baseY: -0.6, color: 0x260709, phase: 0.3, amp: 1.55 },
        { radius: 34.5, height: 8.2, baseY: -0.2, color: 0x170305, phase: 1.7, amp: 2.15 }
      ];
      layers.forEach((cfg) => {
        const geo = new THREE.CylinderGeometry(cfg.radius, cfg.radius * 1.05, cfg.height, 72, 1, true);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          if (y > 0) {
            const ang = Math.atan2(pos.getZ(i), pos.getX(i));
            const ridge =
              Math.sin(ang * 3 + cfg.phase) * cfg.amp +
              Math.cos(ang * 5 - cfg.phase * 1.4) * (cfg.amp * 0.55) +
              Math.sin(ang * 9 + cfg.phase * 2.1) * (cfg.amp * 0.25);
            pos.setY(i, y + ridge);
          }
        }
        geo.computeVertexNormals();
        const mat = new THREE.MeshBasicMaterial({
          color: cfg.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92
        });
        const ring = new THREE.Mesh(geo, mat);
        ring.position.y = cfg.baseY;
        this.scene.add(ring);
      });

      // 远空漂浮夜云薄岚
      const cloudTex = this._createGlowTexture(
        'rgba(182, 92, 74, 0.28)',
        'rgba(128, 42, 34, 0.14)',
        'rgba(45, 8, 8, 0)'
      );
      [
        { x: -10, y: 9.2, z: -20, sx: 14, sy: 3.4, speed: 0.18 },
        { x: 3.5, y: 11.0, z: -23, sx: 16, sy: 3.8, speed: 0.13 },
        { x: 11, y: 8.4, z: -19, sx: 12, sy: 3.0, speed: 0.22 }
      ].forEach((c) => {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: cloudTex,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
            fog: false
          })
        );
        sp.position.set(c.x, c.y, c.z);
        sp.scale.set(c.sx, c.sy, 1);
        this.scene.add(sp);
        this.skyClouds.push({ sprite: sp, speed: c.speed, baseX: c.x });
      });
    }

    // 轻量程序化七层塔：作为 GLB 加载完成前的瞬时占位与断网兜底
    _buildProceduralFallback() {
      const THREE = this.THREE;
      this.proceduralGroup = new THREE.Group();
      this.pagodaGroup.add(this.proceduralGroup);

      const darkLacquerMat = new THREE.MeshStandardMaterial({
        color: 0x4b0d0b,
        roughness: 0.58,
        metalness: 0.12
      });
      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x260809,
        roughness: 0.48,
        metalness: 0.28
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xe3b85b,
        emissive: 0x452806,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.78
      });
      const baseStoneMat = new THREE.MeshStandardMaterial({
        color: 0x2a0b0b,
        roughness: 0.72,
        metalness: 0.1
      });

      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.7, 8), baseStoneMat);
      pedestal.position.y = 0.35;
      this.proceduralGroup.add(pedestal);

      // 地面柔光托盘（无论占位还是真实 GLB 都共用）
      const floorGlowTex = this._createGlowTexture(
        'rgba(248, 198, 98, 0.34)',
        'rgba(182, 42, 22, 0.12)',
        'rgba(24, 4, 5, 0)'
      );
      const floorGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshBasicMaterial({
          map: floorGlowTex,
          transparent: true,
          opacity: 0.62,
          depthWrite: false
        })
      );
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.y = 0.02;
      this.pagodaGroup.add(floorGlow);

      let currentY = 1.05;
      for (let i = 0; i < 7; i++) {
        const tierNum = i + 1;
        const t = i / 6;
        const bodyRadius = 2.05 * (1 - t * 0.48);
        const bodyHeight = 1.18 * (1 - t * 0.24);
        const eaveRadius = bodyRadius * 1.48;
        const eaveHeight = 0.36 * (1 - t * 0.16);

        const tg = new THREE.Group();
        tg.position.y = currentY;
        this.proceduralGroup.add(tg);

        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(bodyRadius * 0.96, bodyRadius, bodyHeight, 8),
          darkLacquerMat
        );
        body.position.y = bodyHeight / 2;
        tg.add(body);

        const winMat = new THREE.MeshStandardMaterial({
          color: 0x3b180a,
          emissive: 0xffba49,
          emissiveIntensity: 0.05,
          roughness: 0.35
        });

        for (let side = 0; side < 8; side++) {
          const faceAngle = (side * Math.PI) / 4 + Math.PI / 8;
          const faceDist = bodyRadius * 0.915;
          const win = new THREE.Mesh(
            new THREE.PlaneGeometry(bodyRadius * 0.38, bodyHeight * 0.54),
            winMat
          );
          win.position.set(Math.cos(faceAngle) * faceDist, bodyHeight * 0.52, Math.sin(faceAngle) * faceDist);
          win.lookAt(Math.cos(faceAngle) * (faceDist + 2), bodyHeight * 0.52, Math.sin(faceAngle) * (faceDist + 2));
          tg.add(win);
        }

        const roof = new THREE.Mesh(new THREE.ConeGeometry(eaveRadius, eaveHeight, 8), roofMat);
        roof.position.y = bodyHeight + eaveHeight * 0.42;
        roof.rotation.y = Math.PI / 8;
        tg.add(roof);

        for (let c = 0; c < 8; c++) {
          const cAngle = (c * Math.PI) / 4;
          const pivot = new THREE.Group();
          pivot.position.set(Math.cos(cAngle) * eaveRadius * 0.99, bodyHeight + 0.05, Math.sin(cAngle) * eaveRadius * 0.99);
          const bellMesh = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 6), goldMat);
          bellMesh.position.y = -0.09;
          pivot.add(bellMesh);
          tg.add(pivot);
          this.cornerBells.push({ pivot, phase: c * 0.9 + i * 0.7 });
        }

        this.tiers.push({
          tier: tierNum,
          centerY: currentY + bodyHeight * 0.55,
          winMat
        });
        currentY += bodyHeight + eaveHeight * 0.62;
      }

      const spireMast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 1.7, 8), goldMat);
      spireMast.position.y = currentY + 0.85;
      this.proceduralGroup.add(spireMast);
    }

    // ---------------------------------------------------------
    // 为真·鸡鸣寺 GLB 模型（及占位塔）准备的 7 层心灯光环、点光源与塔刹光柱
    // ---------------------------------------------------------
    _buildTierLightFX() {
      const THREE = this.THREE;
      this.tierFXGroup = new THREE.Group();
      this.pagodaGroup.add(this.tierFXGroup);

      // 主光合并：前院一念堂与宝鼎暖光 + 上下两盏宝塔共享动态点光源（全场景总计 ≤ 5 盏点光源）
      this.courtyardLight = new THREE.PointLight(0xff8e3c, 1.28, 9.5, 1.5);
      this.courtyardLight.position.set(0.05, 1.75, 3.1);
      this.pagodaGroup.add(this.courtyardLight);

      this.pagodaLowerLight = new THREE.PointLight(0xffba52, 0, 10.5, 1.5);
      this.pagodaLowerLight.position.set(0, 3.6, 2.2);
      this.tierFXGroup.add(this.pagodaLowerLight);

      this.pagodaUpperLight = new THREE.PointLight(0xffd275, 0, 11.5, 1.5);
      this.pagodaUpperLight.position.set(0, 7.2, 2.2);
      this.tierFXGroup.add(this.pagodaUpperLight);

      // 隐形塔身点选辅助圆柱（用于第二幕 3D 直接点选塔层）
      this.tierPickMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 2.55, 7.2, 12),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false
        })
      );
      this.tierPickMesh.position.set(0, 5.9, 0);
      this.tierFXGroup.add(this.tierPickMesh);

      const lanternGlowTex = this._createGlowTexture(
        'rgba(255, 244, 196, 0.96)',
        'rgba(255, 184, 72, 0.48)',
        'rgba(235, 110, 28, 0)'
      );
      const auraTex = this._createGlowTexture(
        'rgba(255, 224, 138, 0.45)',
        'rgba(235, 148, 52, 0.18)',
        'rgba(235, 148, 52, 0)'
      );

      // 对应真实鸡鸣寺微缩沙盘 1..7 层塔身垂直高度（总高 10.8 单位）
      const tierHeights = [3.05, 4.02, 4.96, 5.9, 6.84, 7.78, 8.68];
      const tierRadii = [2.35, 2.18, 2.04, 1.92, 1.82, 1.72, 1.62];

      for (let i = 0; i < 7; i++) {
        const tierNum = i + 1;
        const y = tierHeights[i];
        const r = tierRadii[i];

        const fxGroup = new THREE.Group();
        fxGroup.position.set(0, y, 0);
        this.tierFXGroup.add(fxGroup);

        // 1. 细腻金色心灯光环（贴合该层飞檐外缘）
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffd982,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.026, 8, 48), ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.18;
        fxGroup.add(ring);

        // 2. 4 盏环绕该层的微光心灯精灵
        const cornerOrbs = [];
        for (let c = 0; c < 4; c++) {
          const ang = (c * Math.PI) / 2 + Math.PI / 4;
          const orbMat = new THREE.SpriteMaterial({
            map: lanternGlowTex,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          });
          const orb = new THREE.Sprite(orbMat);
          orb.position.set(Math.cos(ang) * (r * 0.92), -0.08, Math.sin(ang) * (r * 0.92));
          orb.scale.set(0.72, 0.72, 1);
          fxGroup.add(orb);
          cornerOrbs.push({ sprite: orb, baseY: -0.08, phase: c * 1.4 + i * 0.8 });
        }

        // 3. 塔层暖光光晕
        const auraSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: auraTex,
            transparent: true,
            opacity: 0.02,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          })
        );
        auraSprite.scale.set(r * 2.85, 2.3, 1);
        fxGroup.add(auraSprite);

        this.tierEffects.push({
          tier: tierNum,
          centerY: y,
          radius: r,
          group: fxGroup,
          ringMat,
          cornerOrbs,
          auraSprite,
          targetIntensity: 0,
          currentIntensity: 0,
          pulse: 0
        });
      }

      // 塔刹明珠与第四幕冲天光柱
      this.spireOrb = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lanternGlowTex,
          transparent: true,
          opacity: 0.25,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      this.spireOrb.position.set(0, 10.65, 0);
      this.spireOrb.scale.set(1.25, 1.25, 1);
      this.tierFXGroup.add(this.spireOrb);

      const beamTex = this._createGlowTexture(
        'rgba(255, 232, 168, 0.72)',
        'rgba(240, 175, 72, 0.26)',
        'rgba(240, 175, 72, 0)'
      );
      this.spireBeam = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: beamTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      this.spireBeam.position.set(0, 11.4, 0);
      this.spireBeam.scale.set(3.8, 7.6, 1);
      this.tierFXGroup.add(this.spireBeam);

      this._buildIgnitionSparks(lanternGlowTex);
    }

    _buildIgnitionSparks(sparkTex) {
      const THREE = this.THREE;
      const count = 120;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3 + 1] = -99;
        this.ignitionSparks.push({
          vx: 0,
          vy: 0,
          vz: 0,
          life: 0,
          maxLife: 1
        });
      }
      this.sparkGeo = new THREE.BufferGeometry();
      this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.sparkPoints = new THREE.Points(
        this.sparkGeo,
        new THREE.PointsMaterial({
          size: 0.34,
          map: sparkTex,
          color: 0xffe49c,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      this.tierFXGroup.add(this.sparkPoints);
    }

    _emitTierBurst(tierNumber, count = 28) {
      if (!this.sparkGeo || !this.ignitionSparks.length) return;
      const idx = Math.max(0, Math.min(this.tierEffects.length - 1, (Number(tierNumber) || 1) - 1));
      const tierObj = this.tierEffects[idx];
      if (!tierObj) return;

      const posArr = this.sparkGeo.attributes.position.array;
      const baseY = tierObj.centerY;
      const radius = tierObj.radius * 0.96;
      let spawned = 0;

      for (let i = 0; i < this.ignitionSparks.length && spawned < count; i++) {
        const sp = this.ignitionSparks[i];
        if (sp.life > 0) continue;
        const ang = (spawned / count) * Math.PI * 2 + Math.random() * 0.45;
        const r = radius * (0.82 + Math.random() * 0.25);
        posArr[i * 3] = Math.cos(ang) * r;
        posArr[i * 3 + 1] = baseY + (Math.random() - 0.5) * 0.24;
        posArr[i * 3 + 2] = Math.sin(ang) * r;

        const outSpeed = 0.55 + Math.random() * 0.95;
        sp.vx = Math.cos(ang) * outSpeed - Math.sin(ang) * 0.38;
        sp.vy = 1.2 + Math.random() * 1.9;
        sp.vz = Math.sin(ang) * outSpeed + Math.cos(ang) * 0.38;
        sp.maxLife = 0.85 + Math.random() * 0.65;
        sp.life = sp.maxLife;
        spawned++;
      }
      this.sparkGeo.attributes.position.needsUpdate = true;
    }

    // ---------------------------------------------------------
    // 庭院高清组件叠装与替换：超清「一念堂」金匾、双红灯笼、精雕青铜宝鼎+香烟、花坛护墙补全、低矮立体古树与多色夜樱花灌丛
    // ---------------------------------------------------------
    _createSeededRandom(seed) {
      let s = (seed >>> 0) || 1234567;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }

    _createPlaqueTexture(text) {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 384;
      const ctx = canvas.getContext('2d');

      const bg = ctx.createLinearGradient(0, 0, 0, 384);
      bg.addColorStop(0, '#1e0b09');
      bg.addColorStop(0.5, '#2b110d');
      bg.addColorStop(1, '#160706');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 384);

      ctx.strokeStyle = 'rgba(255, 200, 120, 0.045)';
      ctx.lineWidth = 2;
      for (let y = 12; y < 384; y += 9) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1024, y);
        ctx.stroke();
      }

      ctx.strokeStyle = '#f3d282';
      ctx.lineWidth = 12;
      ctx.strokeRect(18, 18, 988, 348);

      ctx.strokeStyle = '#c8963c';
      ctx.lineWidth = 5;
      ctx.strokeRect(38, 38, 948, 308);

      const corners = [
        [38, 38, 1, 1],
        [986, 38, -1, 1],
        [38, 346, 1, -1],
        [986, 346, -1, -1]
      ];
      ctx.strokeStyle = '#ffe59c';
      ctx.lineWidth = 5;
      corners.forEach(([cx, cy, sx, sy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + sx * 12, cy + sy * 44);
        ctx.lineTo(cx + sx * 12, cy + sy * 12);
        ctx.lineTo(cx + sx * 44, cy + sy * 12);
        ctx.stroke();
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 172px "KaiTi", "STKaiti", "Songti SC", "Noto Serif SC", serif';
      const spaced = Array.from(String(text || '一念堂')).join(' ');

      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = '#8b5a14';
      ctx.fillText(spaced, 514, 198);

      ctx.shadowColor = 'rgba(255, 224, 140, 0.45)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      const goldGrad = ctx.createLinearGradient(0, 96, 0, 290);
      goldGrad.addColorStop(0, '#fff4c4');
      goldGrad.addColorStop(0.45, '#f2ca70');
      goldGrad.addColorStop(1, '#c88d2c');
      ctx.fillStyle = goldGrad;
      ctx.fillText(spaced, 512, 194);

      const tex = new this.THREE.CanvasTexture(canvas);
      tex.encoding = this.THREE.sRGBEncoding;
      tex.anisotropy = 4;
      return tex;
    }

    _createBlossomTextureWithPalettes(seed, palettes, stamenColor) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);

      const rand = this._createSeededRandom(seed);

      ctx.strokeStyle = 'rgba(72, 42, 38, 0.78)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(128, 224);
      ctx.quadraticCurveTo(118, 152, 72, 92);
      ctx.moveTo(128, 210);
      ctx.quadraticCurveTo(148, 142, 186, 86);
      ctx.moveTo(126, 175);
      ctx.lineTo(128, 62);
      ctx.stroke();

      for (let i = 0; i < 7; i++) {
        const lx = 68 + rand() * 120;
        const ly = 68 + rand() * 122;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rand() * Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#477a4d' : '#2f5d36';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < 28; i++) {
        const angle = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * 88;
        const fx = 128 + Math.cos(angle) * dist;
        const fy = 126 + Math.sin(angle) * dist * 0.92;
        const petalR = 11 + rand() * 9;
        const pal = palettes[i % palettes.length];
        const rot0 = rand() * Math.PI * 2;

        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(rot0);
        for (let p = 0; p < 5; p++) {
          ctx.save();
          ctx.rotate((p * Math.PI * 2) / 5);
          const g = ctx.createRadialGradient(0, -petalR * 0.35, 1, 0, -petalR * 0.65, petalR);
          g.addColorStop(0, pal[0]);
          g.addColorStop(1, pal[1]);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(0, -petalR * 0.65, petalR * 0.46, petalR * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = stamenColor;
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const tex = new this.THREE.CanvasTexture(canvas);
      tex.encoding = this.THREE.sRGBEncoding;
      return tex;
    }

    _createBlossomClusterTexture() {
      return this._createBlossomTextureWithPalettes(
        20261021,
        [
          ['#fff4f7', '#ffd6e2'],
          ['#ffe6ee', '#ffb9cb'],
          ['#ffd9e5', '#f59eb6'],
          ['#fff8fa', '#ffc9d9']
        ],
        '#f8d26c'
      );
    }

    _createRoseBlossomClusterTexture() {
      return this._createBlossomTextureWithPalettes(
        20261028,
        [
          ['#ffeaf0', '#ffa8c2'],
          ['#ffd9e4', '#f27da3'],
          ['#ffc8da', '#e66b93'],
          ['#fff2f6', '#ffb6cd']
        ],
        '#ffe082'
      );
    }

    _createFoliageClusterTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);

      const rand = this._createSeededRandom(88421);
      const greens = ['#1d4224', '#295630', '#3b6e40', '#5a9052', '#6ea360'];

      for (let i = 0; i < 48; i++) {
        const ang = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * 90;
        const x = 128 + Math.cos(ang) * dist;
        const y = 128 + Math.sin(ang) * dist;
        const rx = 16 + rand() * 14;
        const ry = 8 + rand() * 7;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI * 2);
        ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const tex = new this.THREE.CanvasTexture(canvas);
      tex.encoding = this.THREE.sRGBEncoding;
      return tex;
    }

    _createSmokeTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
      g.addColorStop(0, 'rgba(255, 244, 218, 0.55)');
      g.addColorStop(0.45, 'rgba(232, 212, 182, 0.22)');
      g.addColorStop(1, 'rgba(200, 180, 155, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new this.THREE.CanvasTexture(canvas);
    }

    _createSakuraPetalTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 64, 64);

      const grad = ctx.createLinearGradient(32, 8, 32, 56);
      grad.addColorStop(0, '#fff7fa');
      grad.addColorStop(0.5, '#ffd0df');
      grad.addColorStop(1, '#f094b2');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(32, 56);
      ctx.bezierCurveTo(10, 44, 12, 18, 25, 11);
      ctx.lineTo(32, 18);
      ctx.lineTo(39, 11);
      ctx.bezierCurveTo(52, 18, 54, 44, 32, 56);
      ctx.closePath();
      ctx.fill();

      const tex = new this.THREE.CanvasTexture(canvas);
      tex.encoding = this.THREE.sRGBEncoding;
      return tex;
    }

    _createWishTagTexture(wishText) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 256, 96);

      const bg = ctx.createLinearGradient(0, 0, 0, 96);
      bg.addColorStop(0, 'rgba(130, 22, 18, 0.92)');
      bg.addColorStop(1, 'rgba(64, 10, 9, 0.92)');
      ctx.fillStyle = bg;
      ctx.strokeStyle = 'rgba(246, 206, 120, 0.9)';
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.moveTo(18, 8);
      ctx.lineTo(238, 8);
      ctx.quadraticCurveTo(248, 8, 248, 18);
      ctx.lineTo(248, 78);
      ctx.quadraticCurveTo(248, 88, 238, 88);
      ctx.lineTo(18, 88);
      ctx.quadraticCurveTo(8, 88, 8, 78);
      ctx.lineTo(8, 18);
      ctx.quadraticCurveTo(8, 8, 18, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const chars = Array.from(String(wishText || '岁岁常相见').trim());
      const clipped = chars.length > 11 ? chars.slice(0, 10).join('') + '…' : chars.join('');
      ctx.fillStyle = '#ffebc0';
      ctx.font = 'bold 24px "Songti SC", "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clipped, 128, 49);

      const tex = new this.THREE.CanvasTexture(canvas);
      tex.encoding = this.THREE.sRGBEncoding;
      return tex;
    }

    _buildCourtyardHeroDetails() {
      const THREE = this.THREE;
      this.courtyardHeroGroup = new THREE.Group();
      this.courtyardHeroGroup.visible = false;
      this.pagodaGroup.add(this.courtyardHeroGroup);

      // 1. 「一念堂」超清立体鎏金木匾（x=0.03, y=1.69, z=2.25）
      const plaqueGroup = new THREE.Group();
      plaqueGroup.position.set(0.03, 1.69, 2.25);

      const frameMat = new THREE.MeshStandardMaterial({
        color: 0xd5a347,
        emissive: 0x3a2006,
        emissiveIntensity: 0.25,
        roughness: 0.34,
        metalness: 0.72
      });
      const plaqueTex = this._createPlaqueTexture('一念堂');
      const frontMat = new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.42,
        metalness: 0.25,
        emissive: 0x452d0a,
        emissiveMap: plaqueTex,
        emissiveIntensity: 0.35
      });
      const plaqueMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.06, 0.31, 0.055),
        [frameMat, frameMat, frameMat, frameMat, frontMat, frameMat]
      );
      plaqueGroup.add(plaqueMesh);
      this.courtyardHeroGroup.add(plaqueGroup);

      // 2. 门前两侧发光 3D 红灯笼
      const lanternGlowTex = this._createGlowTexture(
        'rgba(255, 200, 120, 0.92)',
        'rgba(235, 65, 35, 0.42)',
        'rgba(180, 20, 10, 0)'
      );
      this._buildRedLantern(-0.7, 1.56, 2.26, lanternGlowTex, 0.0);
      this._buildRedLantern(0.74, 1.56, 2.26, lanternGlowTex, 1.8);

      // 3. 精雕 3D 青铜三足双耳宝鼎香炉 + 炉火微光 + 袅袅青烟
      this._buildBronzeIncenseBurner(0.07, 0.47, 4.12);

      // 4. 补全删树后的地面石板、苔藓花坛与后右黄墙灰瓦压顶
      this._buildCourtyardGroundAndWallPatches();

      // 5. 庭院石灯笼 4 盏
      this._buildCourtyardStoneLanterns(lanternGlowTex);

      // 6. 庭院低矮错落立体古树、多色夜樱花簇与低矮花灌木
      this._buildCourtyardTrees();
    }

    _buildCourtyardStoneLanterns(glowTex) {
      const THREE = this.THREE;
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x807d77,
        roughness: 0.88,
        metalness: 0.04
      });
      const darkCapMat = new THREE.MeshStandardMaterial({
        color: 0x57595e,
        roughness: 0.82,
        metalness: 0.06
      });
      const fireCoreMat = new THREE.MeshStandardMaterial({
        color: 0xffe4a8,
        emissive: 0xffa838,
        emissiveIntensity: 1.15,
        roughness: 0.35
      });

      const positions = [
        { x: -1.68, y: 0.44, z: 3.45 },
        { x: 1.72, y: 0.44, z: 3.45 },
        { x: -1.92, y: 0.46, z: -2.25 },
        { x: 1.96, y: 0.46, z: -2.35 }
      ];

      positions.forEach((p) => {
        const g = new THREE.Group();
        g.position.set(p.x, p.y, p.z);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 6), stoneMat);
        base.position.y = 0.04;
        g.add(base);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 6), stoneMat);
        pole.position.y = 0.25;
        g.add(pole);

        const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.06, 6), stoneMat);
        tray.position.y = 0.45;
        g.add(tray);

        const fireCore = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 6), fireCoreMat);
        fireCore.position.y = 0.55;
        g.add(fireCore);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.13, 6), darkCapMat);
        roof.position.y = 0.67;
        g.add(roof);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkCapMat);
        finial.position.y = 0.75;
        g.add(finial);

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          })
        );
        halo.position.y = 0.55;
        halo.scale.set(0.75, 0.75, 1);
        g.add(halo);

        this.courtyardHeroGroup.add(g);
      });
    }

    _buildRedLantern(x, y, z, glowTex, phase) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      g.position.set(x, y, z);

      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xe6b95c,
        roughness: 0.3,
        metalness: 0.78
      });
      const silkMat = new THREE.MeshStandardMaterial({
        color: 0xd92519,
        emissive: 0xff3b1f,
        emissiveIntensity: 0.85,
        roughness: 0.48,
        metalness: 0.08
      });

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), goldMat);
      rod.position.y = 0.22;
      g.add(rod);

      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.042, 12), goldMat);
      topCap.position.y = 0.125;
      g.add(topCap);

      const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.068, 0.038, 12), goldMat);
      botCap.position.y = -0.125;
      g.add(botCap);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), silkMat);
      body.scale.set(1.0, 0.92, 1.0);
      g.add(body);

      const tasselPivot = new THREE.Group();
      tasselPivot.position.y = -0.145;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), goldMat);
      bead.position.y = -0.025;
      tasselPivot.add(bead);
      const tassel = new THREE.Mesh(
        new THREE.ConeGeometry(0.028, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: 0xc91e14, emissive: 0x610b08, roughness: 0.7 })
      );
      tassel.position.y = -0.11;
      tasselPivot.add(tassel);
      g.add(tasselPivot);
      this.lanternTassels.push({ pivot: tasselPivot, phase });

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      halo.scale.set(0.95, 0.95, 1);
      g.add(halo);

      this.courtyardHeroGroup.add(g);
    }

    _buildBronzeIncenseBurner(x, y, z) {
      const THREE = this.THREE;
      const g = new THREE.Group();
      g.position.set(x, y, z);

      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x8f8a82,
        roughness: 0.85,
        metalness: 0.05
      });
      const bronzeMat = new THREE.MeshStandardMaterial({
        color: 0x3b2c21,
        roughness: 0.38,
        metalness: 0.76
      });
      const goldTrimMat = new THREE.MeshStandardMaterial({
        color: 0xdca94e,
        emissive: 0x382005,
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.85
      });

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.09, 8), stoneMat);
      pad.position.y = 0.045;
      g.add(pad);

      const bronzeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.06, 16), bronzeMat);
      bronzeBase.position.y = 0.12;
      g.add(bronzeBase);

      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.058, 0.28, 10), bronzeMat);
        leg.position.set(Math.cos(ang) * 0.22, 0.26, Math.sin(ang) * 0.22);
        leg.rotation.z = -Math.cos(ang) * 0.18;
        leg.rotation.x = Math.sin(ang) * 0.18;
        g.add(leg);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), goldTrimMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(Math.cos(ang) * 0.23, 0.22, Math.sin(ang) * 0.23);
        g.add(ring);
      }

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), bronzeMat);
      belly.scale.set(1.0, 0.72, 1.0);
      belly.position.y = 0.52;
      g.add(belly);

      const bandLow = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.016, 8, 28), goldTrimMat);
      bandLow.rotation.x = Math.PI / 2;
      bandLow.position.y = 0.48;
      g.add(bandLow);

      const bandHigh = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.018, 8, 28), goldTrimMat);
      bandHigh.rotation.x = Math.PI / 2;
      bandHigh.position.y = 0.62;
      g.add(bandHigh);

      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.16, 18), bronzeMat);
      neck.position.y = 0.71;
      g.add(neck);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 28), bronzeMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.78;
      g.add(rim);

      [-1, 1].forEach((dir) => {
        const earCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 0.28, 0.54, 0),
          new THREE.Vector3(dir * 0.42, 0.66, 0),
          new THREE.Vector3(dir * 0.4, 0.9, 0),
          new THREE.Vector3(dir * 0.29, 0.84, 0)
        ]);
        const ear = new THREE.Mesh(new THREE.TubeGeometry(earCurve, 14, 0.026, 8, false), bronzeMat);
        g.add(ear);

        const earTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), goldTrimMat);
        earTip.position.set(dir * 0.4, 0.9, 0);
        g.add(earTip);
      });

      const ember = new THREE.Mesh(
        new THREE.CircleGeometry(0.22, 18),
        new THREE.MeshBasicMaterial({ color: 0xff6b24 })
      );
      ember.rotation.x = -Math.PI / 2;
      ember.position.y = 0.785;
      g.add(ember);

      const emberHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this._createGlowTexture(
            'rgba(255, 196, 108, 0.88)',
            'rgba(255, 112, 36, 0.36)',
            'rgba(180, 32, 8, 0)'
          ),
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      emberHalo.position.set(0, 0.9, 0);
      emberHalo.scale.set(1.05, 1.05, 1);
      g.add(emberHalo);

      for (let p = 0; p < 6; p++) {
        const ang = (p * Math.PI) / 3;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.26, 6), bronzeMat);
        pillar.position.set(Math.cos(ang) * 0.23, 0.91, Math.sin(ang) * 0.23);
        g.add(pillar);
      }

      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(0.39, 0.2, 6), bronzeMat);
      roof1.position.y = 1.1;
      g.add(roof1);

      const roof1Trim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.012, 6, 6), goldTrimMat);
      roof1Trim.rotation.x = Math.PI / 2;
      roof1Trim.position.y = 1.01;
      g.add(roof1Trim);

      const upperDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 6), bronzeMat);
      upperDrum.position.y = 1.22;
      g.add(upperDrum);

      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.17, 6), bronzeMat);
      roof2.position.y = 1.34;
      g.add(roof2);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), goldTrimMat);
      finial.position.y = 1.46;
      g.add(finial);

      const smokeTex = this._createSmokeTexture();
      for (let s = 0; s < 16; s++) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: smokeTex,
            transparent: true,
            opacity: 0.0,
            depthWrite: false
          })
        );
        const progress = s / 16;
        sp.position.set(0, 1.15 + progress * 2.1, 0);
        g.add(sp);
        this.incenseSmoke.push({
          sprite: sp,
          progress,
          speed: 0.14 + (s % 4) * 0.025,
          phase: s * 0.72,
          swayAmp: 0.12 + (s % 3) * 0.045
        });
      }

      this.courtyardHeroGroup.add(g);
    }

    _buildCourtyardGroundAndWallPatches() {
      const THREE = this.THREE;
      const group = new THREE.Group();

      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x8e9299,
        roughness: 0.92,
        metalness: 0.04
      });
      const curbMat = new THREE.MeshStandardMaterial({
        color: 0x6d6a65,
        roughness: 0.88,
        metalness: 0.05
      });
      const mossMat = new THREE.MeshStandardMaterial({
        color: 0x283622,
        roughness: 0.95,
        metalness: 0.02
      });
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xb6822c,
        roughness: 0.86,
        metalness: 0.04
      });
      const copingMat = new THREE.MeshStandardMaterial({
        color: 0x454a52,
        roughness: 0.8,
        metalness: 0.06
      });

      // 封补清除原模型绿色树丛后的地面石板（顶面与庭院地坪 Y≈0.42 齐平）
      const subFloors = [
        { x: -2.72, z: -1.1, w: 2.02, d: 2.25 },
        { x: 2.72, z: -1.24, w: 2.02, d: 2.48 },
        { x: 1.72, z: -3.86, w: 4.1, d: 1.56 }
      ];
      subFloors.forEach((p) => {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.03, p.d), floorMat);
        slab.position.set(p.x, 0.405, p.z);
        group.add(slab);
      });

      // 低矮古寺青石围边与苔藓花坛土层，让新种植的古树与花灌木自然生根
      const beds = [
        { x: -2.72, z: -1.1, w: 1.62, d: 2.1 },
        { x: 2.72, z: -1.2, w: 1.62, d: 2.3 },
        { x: 1.75, z: -3.86, w: 3.5, d: 1.04 }
      ];
      beds.forEach((b) => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.14, 0.07, b.d + 0.14), curbMat);
        curb.position.set(b.x, 0.435, b.z);
        group.add(curb);

        const soil = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.06, b.d), mossMat);
        soil.position.set(b.x, 0.45, b.z);
        group.add(soil);
      });

      // 补全后右院墙及右后转角黄墙灰瓦压顶（与原后左墙顶 Y≈1.60 顺滑衔接）
      const addWallSegment = (x, z, w, d) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.04, d), wallMat);
        wall.position.set(x, 0.96, z);
        group.add(wall);

        const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.15, d + 0.08), copingMat);
        coping.position.set(x, 1.525, z);
        group.add(coping);
      };
      addWallSegment(1.72, -4.64, 4.04, 0.24);
      addWallSegment(3.7, -3.72, 0.24, 1.88);

      this.courtyardHeroGroup.add(group);
    }

    _buildCourtyardTrees() {
      const THREE = this.THREE;
      const blossomTex = this._createBlossomClusterTexture();
      const roseBlossomTex = this._createRoseBlossomClusterTexture();
      const foliageTex = this._createFoliageClusterTexture();

      const barkMat = new THREE.MeshStandardMaterial({
        color: 0x3a251c,
        roughness: 0.92,
        metalness: 0.04
      });
      const blossomMat = new THREE.MeshStandardMaterial({
        map: blossomTex,
        alphaTest: 0.24,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0.02,
        emissive: 0x3b1520,
        emissiveIntensity: 0.2
      });
      const roseBlossomMat = new THREE.MeshStandardMaterial({
        map: roseBlossomTex,
        alphaTest: 0.24,
        side: THREE.DoubleSide,
        roughness: 0.76,
        metalness: 0.02,
        emissive: 0x421222,
        emissiveIntensity: 0.22
      });
      const foliageMat = new THREE.MeshStandardMaterial({
        map: foliageTex,
        alphaTest: 0.25,
        side: THREE.DoubleSide,
        roughness: 0.82,
        metalness: 0.02,
        emissive: 0x0f2614,
        emissiveIntensity: 0.28
      });

      const quadGeo = new THREE.PlaneGeometry(1.0, 1.0);
      const dummy = new THREE.Object3D();
      const matrixBuckets = {
        blossom: [],
        rose: [],
        foliage: []
      };

      const collectCluster = (kind, wx, wy, wz, size, rand) => {
        const list = matrixBuckets[kind];
        for (let k = 0; k < 3; k++) {
          dummy.position.set(wx, wy, wz);
          dummy.rotation.set(
            (rand() - 0.5) * 0.65,
            (k * Math.PI) / 3 + rand() * 0.4,
            (rand() - 0.5) * 0.55
          );
          dummy.scale.setScalar(size * (0.85 + rand() * 0.3));
          dummy.updateMatrix();
          list.push(dummy.matrix.clone());
        }
      };

      const pickClusterKind = (type, rand) => {
        const r = rand();
        if (type === 'sakura') {
          return r < 0.62 ? 'blossom' : r < 0.84 ? 'rose' : 'foliage';
        }
        if (type === 'rose') {
          return r < 0.58 ? 'rose' : r < 0.82 ? 'blossom' : 'foliage';
        }
        if (type === 'mixed') {
          return r < 0.3 ? 'blossom' : r < 0.52 ? 'rose' : 'foliage';
        }
        return r < 0.84 ? 'foliage' : r < 0.94 ? 'blossom' : 'rose';
      };

      // 14 株错落有致的低矮伞状古树与夜樱（冠层集中在 Y≈1.4~2.9，映衬一念堂与塔身底层而不遮挡中上塔檐）
      const treeSpecs = [
        // 左庭院（4 株）
        { x: -2.65, z: 0.22, baseY: 0.46, height: 1.88, spread: 1.08, type: 'sakura', seed: 101 },
        { x: -2.88, z: -0.58, baseY: 0.46, height: 2.28, spread: 1.24, type: 'rose', seed: 202 },
        { x: -2.38, z: -1.62, baseY: 0.46, height: 1.96, spread: 1.12, type: 'ancient', seed: 303 },
        { x: -2.95, z: -2.95, baseY: 0.46, height: 2.18, spread: 1.18, type: 'mixed', seed: 317 },
        // 前左前院（2 株低矮景樱）
        { x: -2.92, z: 3.35, baseY: 0.46, height: 1.68, spread: 0.96, type: 'sakura', seed: 141 },
        { x: -2.78, z: 2.15, baseY: 0.46, height: 1.56, spread: 0.88, type: 'rose', seed: 163 },
        // 右庭院（4 株）
        { x: 2.78, z: 1.15, baseY: 0.46, height: 1.84, spread: 1.05, type: 'sakura', seed: 404 },
        { x: 2.86, z: -0.45, baseY: 0.46, height: 2.32, spread: 1.26, type: 'mixed', seed: 505 },
        { x: 2.46, z: -1.68, baseY: 0.46, height: 2.02, spread: 1.14, type: 'rose', seed: 606 },
        { x: 3.02, z: -2.95, baseY: 0.46, height: 2.15, spread: 1.18, type: 'ancient', seed: 641 },
        // 后院（4 株填补后右删树区并环抱佛塔底座）
        { x: -1.62, z: -3.82, baseY: 0.46, height: 2.08, spread: 1.12, type: 'sakura', seed: 701 },
        { x: 0.45, z: -3.88, baseY: 0.46, height: 1.95, spread: 1.08, type: 'ancient', seed: 733 },
        { x: 1.68, z: -3.72, baseY: 0.46, height: 2.26, spread: 1.22, type: 'sakura', seed: 769 },
        { x: 2.88, z: -3.85, baseY: 0.46, height: 1.85, spread: 1.05, type: 'mixed', seed: 809 }
      ];

      treeSpecs.forEach((spec) => {
        const rand = this._createSeededRandom(spec.seed);
        const treeGroup = new THREE.Group();
        treeGroup.position.set(spec.x, spec.baseY, spec.z);

        const leanX = (rand() - 0.5) * 0.36;
        const leanZ = (rand() - 0.5) * 0.36;
        const trunkCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(leanX * 0.42, spec.height * 0.3, leanZ * 0.42),
          new THREE.Vector3(leanX, spec.height * 0.56, leanZ)
        ]);
        const trunk = new THREE.Mesh(
          new THREE.TubeGeometry(trunkCurve, 10, 0.11, 7, false),
          barkMat
        );
        treeGroup.add(trunk);

        const crownX = spec.x + leanX;
        const crownY = spec.baseY + spec.height * 0.54;
        const crownZ = spec.z + leanZ;

        const branchCount = 6;
        for (let b = 0; b < branchCount; b++) {
          const ang = (b * Math.PI * 2) / branchCount + rand() * 0.42;
          const reach = spec.spread * (0.58 + rand() * 0.44);
          const rise = spec.height * (0.14 + rand() * 0.22);
          const bx = Math.cos(ang) * reach;
          const bz = Math.sin(ang) * reach;

          const bCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, -0.08, 0),
            new THREE.Vector3(bx * 0.52, rise * 0.65, bz * 0.52),
            new THREE.Vector3(bx, rise, bz)
          ]);
          const branch = new THREE.Mesh(
            new THREE.TubeGeometry(bCurve, 7, 0.044, 6, false),
            barkMat
          );
          branch.position.set(leanX, spec.height * 0.54, leanZ);
          treeGroup.add(branch);

          const fracs = [0.36, 0.58, 0.78, 0.98];
          for (let c = 0; c < fracs.length; c++) {
            const pt = bCurve.getPoint(fracs[c]);
            collectCluster(
              pickClusterKind(spec.type, rand),
              crownX + pt.x + (rand() - 0.5) * 0.24,
              crownY + pt.y + 0.05 + (rand() - 0.5) * 0.16,
              crownZ + pt.z + (rand() - 0.5) * 0.24,
              0.66 + rand() * 0.36,
              rand
            );
          }
        }

        // 双层冠顶花叶簇，消除俯视中空
        [0.22, 0.3].forEach((hFrac, tIdx) => {
          collectCluster(
            pickClusterKind(spec.type, rand),
            crownX + (rand() - 0.5) * 0.18,
            crownY + spec.height * hFrac,
            crownZ + (rand() - 0.5) * 0.18,
            tIdx === 0 ? 1.12 : 0.95,
            rand
          );
        });

        this.courtyardHeroGroup.add(treeGroup);
      });

      // 14 丛低矮庭院花灌木与下层绿植（Y≈0.47~1.05）丰富底层层次
      const shrubSpecs = [
        { x: -3.2, z: 3.75, scale: 0.92, type: 'sakura', seed: 901 },
        { x: -3.15, z: 2.35, scale: 0.85, type: 'mixed', seed: 902 },
        { x: -3.18, z: 0.25, scale: 0.9, type: 'rose', seed: 903 },
        { x: -2.22, z: -0.75, scale: 0.82, type: 'ancient', seed: 904 },
        { x: -3.18, z: -2.05, scale: 0.95, type: 'mixed', seed: 905 },
        { x: -2.55, z: -3.72, scale: 0.88, type: 'sakura', seed: 906 },
        { x: 3.22, z: 1.85, scale: 0.86, type: 'rose', seed: 907 },
        { x: 3.22, z: 0.28, scale: 0.92, type: 'mixed', seed: 908 },
        { x: 2.24, z: -0.82, scale: 0.8, type: 'ancient', seed: 909 },
        { x: 3.22, z: -1.95, scale: 0.94, type: 'sakura', seed: 910 },
        { x: -0.72, z: -4.08, scale: 0.88, type: 'ancient', seed: 911 },
        { x: 1.05, z: -4.1, scale: 0.95, type: 'mixed', seed: 912 },
        { x: 2.32, z: -4.08, scale: 0.92, type: 'rose', seed: 913 },
        { x: 3.25, z: -3.55, scale: 0.86, type: 'sakura', seed: 914 }
      ];

      shrubSpecs.forEach((sh) => {
        const rand = this._createSeededRandom(sh.seed);
        collectCluster('foliage', sh.x, 0.47 + 0.22 * sh.scale, sh.z, 0.72 * sh.scale, rand);

        for (let i = 0; i < 3; i++) {
          const ang = (i * Math.PI * 2) / 3 + rand() * 0.6;
          const dist = (0.14 + rand() * 0.14) * sh.scale;
          collectCluster(
            pickClusterKind(sh.type, rand),
            sh.x + Math.cos(ang) * dist,
            0.47 + (0.24 + rand() * 0.18) * sh.scale,
            sh.z + Math.sin(ang) * dist,
            (0.55 + rand() * 0.24) * sh.scale,
            rand
          );
        }
      });

      // 使用 3 个 InstancedMesh 合并全部花叶簇，极大降低手机 GPU 绘制批次 (Draw Calls)
      const canopyGroup = new THREE.Group();
      const buildInstancedLayer = (matrices, mat) => {
        if (!matrices.length) return null;
        const mesh = new THREE.InstancedMesh(quadGeo, mat, matrices.length);
        for (let i = 0; i < matrices.length; i++) {
          mesh.setMatrixAt(i, matrices[i]);
        }
        mesh.instanceMatrix.needsUpdate = true;
        canopyGroup.add(mesh);
        return mesh;
      };
      buildInstancedLayer(matrixBuckets.blossom, blossomMat);
      buildInstancedLayer(matrixBuckets.rose, roseBlossomMat);
      buildInstancedLayer(matrixBuckets.foliage, foliageMat);
      this.courtyardHeroGroup.add(canopyGroup);
      this.treeCrowns.push({ group: canopyGroup, phase: 0.4, swayAmp: 0.004 });

      this.courtyardBotanicalStats = {
        trees: treeSpecs.length,
        shrubs: shrubSpecs.length,
        blossomInstances: matrixBuckets.blossom.length,
        roseInstances: matrixBuckets.rose.length,
        foliageInstances: matrixBuckets.foliage.length
      };

      this.leftSakuraLight = new THREE.PointLight(0xffcad9, 0.8, 7.5, 1.6);
      this.leftSakuraLight.position.set(-2.6, 2.25, -0.4);
      this.courtyardHeroGroup.add(this.leftSakuraLight);

      this.rightSakuraLight = new THREE.PointLight(0xffcad9, 0.84, 8.2, 1.6);
      this.rightSakuraLight.position.set(2.6, 2.25, -1.2);
      this.courtyardHeroGroup.add(this.rightSakuraLight);
    }

    _flattenOldBurnerInWrapper(wrapper) {
      const THREE = this.THREE;
      const vWorld = new THREE.Vector3();
      const vLocal = new THREE.Vector3();
      const invMat = new THREE.Matrix4();

      wrapper.updateMatrixWorld(true);
      wrapper.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
        const pos = obj.geometry.attributes.position;
        invMat.copy(obj.matrixWorld).invert();
        let modified = false;

        for (let i = 0; i < pos.count; i++) {
          vWorld.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          if (
            vWorld.x >= -0.42 &&
            vWorld.x <= 0.56 &&
            vWorld.z >= 3.6 &&
            vWorld.z <= 4.68 &&
            vWorld.y >= 0.5 &&
            vWorld.y <= 1.65
          ) {
            vWorld.y = 0.47;
            vLocal.copy(vWorld).applyMatrix4(invMat);
            pos.setXYZ(i, vLocal.x, vLocal.y, vLocal.z);
            modified = true;
          }
        }

        if (modified) {
          pos.needsUpdate = true;
          if (pos.data) pos.data.needsUpdate = true;
        }
      });
    }

    // ---------------------------------------------------------
    // 异步加载真实微缩鸡鸣寺 GLB 模型（支持 URL 或 ArrayBuffer）
    // ---------------------------------------------------------
    async loadModel(input) {
      if (!global.JimingGLBLoader || this.disposed) return false;
      const THREE = this.THREE;
      try {
        if (typeof this.options.onStatus === 'function') {
          this.options.onStatus('loading');
        }
        const onProgress =
          typeof this.options.onProgress === 'function'
            ? (ratio, loaded, total) => this.options.onProgress(ratio, loaded, total)
            : null;
        const root = await global.JimingGLBLoader.load(input, onProgress);
        if (this.disposed) return false;

        root.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        rawBox.getSize(size);
        rawBox.getCenter(center);

        const targetHeight = 10.8;
        const scale = targetHeight / Math.max(0.001, size.y);

        // 温柔调校 PBR 粗糙度与金属度，防止混元贴图在暗景中过油或发黑
        root.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            const mat = obj.material;
            if (mat.roughnessMap || mat.metalnessMap) {
              mat.metalness = Math.min(mat.metalness, 0.42);
              mat.roughness = Math.max(mat.roughness, 0.38);
            }
            mat.needsUpdate = true;
          }
        });

        const wrapper = new THREE.Group();
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -rawBox.min.y * scale, -center.z * scale);
        wrapper.add(root);
        wrapper.updateMatrixWorld(true);

        const isDefaultDiorama =
          typeof input === 'string' && /jiming-temple\.glb/i.test(input);
        if (isDefaultDiorama) {
          this._flattenOldBurnerInWrapper(wrapper);
        }

        // 采样塔刹顶部（高度前 15%）所有顶点均值，自动对齐 7 层心灯与塔身轴线
        const topThreshold = targetHeight * 0.85;
        let sumX = 0;
        let sumZ = 0;
        let cnt = 0;
        const vTemp = new THREE.Vector3();
        wrapper.traverse((obj) => {
          if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
          const pos = obj.geometry.attributes.position;
          const step = Math.max(1, Math.floor(pos.count / 2500));
          for (let i = 0; i < pos.count; i += step) {
            vTemp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
            if (vTemp.y >= topThreshold) {
              sumX += vTemp.x;
              sumZ += vTemp.z;
              cnt++;
            }
          }
        });

        if (cnt > 0) {
          this.towerCenterX = sumX / cnt;
          this.towerCenterZ = sumZ / cnt;
        } else {
          this.towerCenterX = 0;
          this.towerCenterZ = 0;
        }

        if (this.tierFXGroup) {
          this.tierFXGroup.position.set(this.towerCenterX, 0, this.towerCenterZ);
        }

        if (this.glbGroup && this.glbGroup.parent) {
          this.glbGroup.parent.remove(this.glbGroup);
        }
        this.glbGroup = wrapper;
        this.glbGroup.scale.setScalar(0.96);
        this.glbFadeProgress = 0;
        this.isFadingInGlb = true;
        this.pagodaGroup.add(this.glbGroup);

        if (this.courtyardHeroGroup) {
          this.courtyardHeroGroup.visible = isDefaultDiorama;
        }
        this.hasLoadedGlb = true;

        if (typeof this.options.onStatus === 'function') {
          this.options.onStatus('ready');
        }
        return true;
      } catch (err) {
        console.warn('[JimingPagodaScene] GLB load fallback to procedural pagoda:', err);
        if (this.proceduralGroup) this.proceduralGroup.visible = true;
        if (typeof this.options.onStatus === 'function') {
          this.options.onStatus('fallback', err);
        }
        return false;
      }
    }

    _buildParticles() {
      const THREE = this.THREE;

      const dustCount = 180;
      const dustPos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 18;
        dustPos[i * 3 + 1] = Math.random() * 14 - 1;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 16;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
      const dustTex = this._createGlowTexture(
        'rgba(255, 240, 188, 1)',
        'rgba(240, 185, 86, 0.5)',
        'rgba(240, 185, 86, 0)'
      );
      this.goldDust = new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({
          size: 0.24,
          map: dustTex,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      this.scene.add(this.goldDust);

      const sakuraCount = 120;
      const sakPos = new Float32Array(sakuraCount * 3);
      for (let i = 0; i < sakuraCount; i++) {
        sakPos[i * 3] = (Math.random() - 0.5) * 16;
        sakPos[i * 3 + 1] = Math.random() * 14;
        sakPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
      }
      const sakGeo = new THREE.BufferGeometry();
      sakGeo.setAttribute('position', new THREE.BufferAttribute(sakPos, 3));
      const sakTex = this._createSakuraPetalTexture();
      this.sakuraPetals = new THREE.Points(
        sakGeo,
        new THREE.PointsMaterial({
          size: 0.28,
          map: sakTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      );
      this.scene.add(this.sakuraPetals);
    }

    _buildSkyLanternPool() {
      const THREE = this.THREE;
      const bodyGeo = new THREE.CylinderGeometry(0.18, 0.13, 0.34, 6, 1, false);
      const lanternMat = new THREE.MeshBasicMaterial({
        color: 0xffd578,
        transparent: true,
        opacity: 0.92
      });
      const glowTex = this._createGlowTexture(
        'rgba(255, 232, 165, 0.9)',
        'rgba(242, 148, 56, 0.35)',
        'rgba(242, 148, 56, 0)'
      );
      this._skyLanternGeo = bodyGeo;
      this._skyLanternMat = lanternMat;
      this._skyLanternGlowTex = glowTex;

      for (let i = 0; i < 36; i++) {
        const group = new THREE.Group();
        group.add(new THREE.Mesh(bodyGeo, lanternMat));
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          })
        );
        sprite.scale.set(0.95, 0.95, 1);
        group.add(sprite);

        const angle = Math.random() * Math.PI * 2;
        const radius = 3.6 + Math.random() * 7.2;
        group.position.set(
          Math.cos(angle) * radius,
          -1.5 - Math.random() * 6,
          Math.sin(angle) * radius - 1.2
        );
        group.visible = false;
        this.scene.add(group);

        this.skyLanterns.push({
          group,
          speed: 0.55 + Math.random() * 0.75,
          swaySpeed: 0.6 + Math.random() * 0.8,
          phase: Math.random() * Math.PI * 2,
          baseX: group.position.x
        });
      }
    }

    _disposeWishLantern(item) {
      if (!item) return;
      if (item.group && item.group.parent) {
        item.group.parent.remove(item.group);
      }
      if (item.haloMat) item.haloMat.dispose();
      if (item.tagMat) {
        if (item.tagMat.map) item.tagMat.map.dispose();
        item.tagMat.dispose();
      }
    }

    spawnWishLantern(wishText) {
      if (!this.THREE || !this.scene || this.disposed) return;
      const THREE = this.THREE;
      while (this.wishLanterns.length >= 12) {
        this._disposeWishLantern(this.wishLanterns.shift());
      }

      const group = new THREE.Group();
      const bodyGeo = this._skyLanternGeo || new THREE.CylinderGeometry(0.18, 0.13, 0.34, 6, 1, false);
      const bodyMat =
        this._skyLanternMat ||
        new THREE.MeshBasicMaterial({ color: 0xffd578, transparent: true, opacity: 0.94 });
      group.add(new THREE.Mesh(bodyGeo, bodyMat));

      const haloMat = new THREE.SpriteMaterial({
        map:
          this._skyLanternGlowTex ||
          this._createGlowTexture('rgba(255,232,165,0.9)', 'rgba(242,148,56,0.35)', 'rgba(242,148,56,0)'),
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.15, 1.15, 1);
      group.add(halo);

      const tagTex = this._createWishTagTexture(wishText);
      const tagMat = new THREE.SpriteMaterial({
        map: tagTex,
        transparent: true,
        opacity: 0.94,
        depthWrite: false
      });
      const tag = new THREE.Sprite(tagMat);
      tag.position.set(0, -0.46, 0);
      tag.scale.set(1.65, 0.62, 1);
      group.add(tag);

      const ang = Math.random() * Math.PI * 2;
      const rad = 2.6 + Math.random() * 2.8;
      group.position.set(Math.cos(ang) * rad, 1.4 + Math.random() * 1.1, Math.sin(ang) * rad + 0.8);
      this.scene.add(group);

      this.wishLanterns.push({
        group,
        haloMat,
        tagMat,
        baseX: group.position.x,
        speed: 0.62 + Math.random() * 0.35,
        swaySpeed: 0.7 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2
      });
    }

    _markInteracted() {
      this.lastInteractAt = this.clock ? this.clock.getElapsedTime() : 0;
    }

    _bindEvents() {
      const el = this.renderer && this.renderer.domElement;
      if (!el) return;

      el.addEventListener('pointerdown', (e) => {
        this._markInteracted();
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          this.prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          this.wasMultiTouch = true;
          this.isDragging = false;
          return;
        }

        if (this.activePointers.size === 1) {
          this.wasMultiTouch = false;
          this.isDragging = true;
          this.dragStartX = e.clientX;
          this.dragStartY = e.clientY;
          this.dragStartYaw = this.targetYawOffset;
          this.dragStartPitch = this.targetPitchOffset;
        }
      });

      global.addEventListener('pointermove', (e) => {
        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.prevPinchDist > 0) {
            const deltaDist = dist - this.prevPinchDist;
            this.targetZoomOffset = Math.max(
              -5.0,
              Math.min(5.5, this.targetZoomOffset - deltaDist * 0.025)
            );
          }
          this.prevPinchDist = dist;
          this._markInteracted();
          return;
        }

        if (!this.isDragging) return;
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        this.targetYawOffset = this.dragStartYaw + dx * 0.0068;
        this.targetPitchOffset = Math.max(-1.6, Math.min(3.2, this.dragStartPitch + dy * 0.012));
        this._markInteracted();
      });

      const releasePointer = (e) => {
        this.activePointers.delete(e.pointerId);
        if (this.activePointers.size < 2) {
          this.prevPinchDist = 0;
        }
        if (this.activePointers.size === 0) {
          this.isDragging = false;
        }
      };
      global.addEventListener('pointerup', releasePointer);
      global.addEventListener('pointercancel', releasePointer);

      el.addEventListener(
        'wheel',
        (e) => {
          if (this.stageMode !== 'pagoda' && this.stageMode !== 'finale') return;
          e.preventDefault();
          this._markInteracted();
          this.targetZoomOffset = Math.max(
            -5.0,
            Math.min(5.5, this.targetZoomOffset + e.deltaY * 0.0045)
          );
        },
        { passive: false }
      );

      this._resizeHandler = () => this.resize();
      global.addEventListener('resize', this._resizeHandler);
    }

    resize() {
      if (!this.renderer || !this.camera || !this.container) return;
      const w = this.container.clientWidth || global.innerWidth;
      const h = this.container.clientHeight || global.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }

    setAutoRotate(enabled) {
      this.autoRotatePaused = !enabled;
      return !this.autoRotatePaused;
    }

    setCameraPreset(preset) {
      const isNarrow = (this.container.clientWidth || global.innerWidth) < 760;
      this.targetPitchOffset = 0;
      this.targetZoomOffset = 0;
      this._markInteracted();

      if (preset === 'courtyard') {
        const currentTotalYaw = this.autoYaw + this.userYawOffset;
        const delta = Math.atan2(Math.sin(-currentTotalYaw), Math.cos(-currentTotalYaw));
        this.targetYawOffset = this.userYawOffset + delta;
        this.targetCamY = 2.95;
        this.targetCamZ = isNarrow ? 10.6 : 8.4;
        this.targetLookY = 1.75;
      } else if (preset === 'spire') {
        this.targetCamY = 4.2;
        this.targetCamZ = isNarrow ? 13.4 : 11.2;
        this.targetLookY = 7.2;
      } else {
        this.targetCamY = 6.2;
        this.targetCamZ = isNarrow ? 17.6 : 14.4;
        this.targetLookY = 4.3;
      }
    }

    pickTierFromClientPoint(clientX, clientY) {
      if (!this.raycaster || !this.camera || !this.renderer || !this.tierPickMesh || !this.tierFXGroup) {
        return null;
      }
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const ndc = new this.THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      this.pagodaGroup.updateMatrixWorld(true);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObject(this.tierPickMesh, false);
      if (!hits || !hits.length) return null;

      const localPt = hits[0].point.clone();
      this.tierFXGroup.worldToLocal(localPt);
      let bestTier = 1;
      let bestDist = Infinity;
      for (let i = 0; i < this.tierEffects.length; i++) {
        const d = Math.abs(localPt.y - this.tierEffects[i].centerY);
        if (d < bestDist) {
          bestDist = d;
          bestTier = this.tierEffects[i].tier;
        }
      }
      return bestTier;
    }

    lightTier(tierNumber) {
      const prevLit = this.litMaxTier;
      const n = Math.max(0, Math.min(7, Number(tierNumber) || 0));
      this.litMaxTier = Math.max(this.litMaxTier, n);
      this.tierEffects.forEach((t) => {
        t.targetIntensity = t.tier <= this.litMaxTier ? (t.tier === 7 ? 1.35 : 1.0) : 0.04;
        if (t.tier > prevLit && t.tier <= this.litMaxTier) {
          t.pulse = 1.0;
          this._emitTierBurst(t.tier, t.tier === 7 ? 44 : 28);
        }
      });
      if (this.litMaxTier >= 7) {
        this.triggerSkyLanterns(true);
      }
    }

    setLitUpTo(tierNumber) {
      const n = Math.max(0, Math.min(7, Number(tierNumber) || 0));
      this.litMaxTier = n;
      this.tierEffects.forEach((t) => {
        t.targetIntensity = t.tier <= n ? (t.tier === 7 ? 1.35 : 1.0) : 0.04;
      });
      if (n >= 7) {
        this.triggerSkyLanterns(true);
      }
    }

    focusOnTier(tierNumber) {
      const idx = Math.max(0, Math.min(this.tierEffects.length - 1, (Number(tierNumber) || 1) - 1));
      const tierObj = this.tierEffects[idx];
      if (!tierObj) return;
      const isNarrow = (this.container.clientWidth || global.innerWidth) < 760;
      this.targetLookY = tierObj.centerY - 0.55;
      this.targetCamY = tierObj.centerY + 1.05;
      this.targetCamZ = isNarrow ? 12.6 : 10.6;
      this.targetZoomOffset = 0;
    }

    setStageMode(mode) {
      this.stageMode = mode;
      const isNarrow = (this.container.clientWidth || global.innerWidth) < 760;
      this.targetPitchOffset = 0;
      this.targetZoomOffset = 0;
      if (mode === 'bell') {
        this.targetCamY = 5.9;
        this.targetCamZ = isNarrow ? 18.2 : 15.2;
        this.targetLookY = 4.6;
        this.triggerSkyLanterns(false);
      } else if (mode === 'pagoda') {
        if (this.litMaxTier > 0 && this.litMaxTier < 7) {
          this.focusOnTier(this.litMaxTier);
        } else {
          this.targetCamY = 6.2;
          this.targetCamZ = isNarrow ? 17.6 : 14.4;
          this.targetLookY = 4.3;
        }
      } else if (mode === 'wishes') {
        this.targetCamY = 6.0;
        this.targetCamZ = isNarrow ? 17.4 : 14.2;
        this.targetLookY = 4.8;
      } else if (mode === 'finale') {
        this.setLitUpTo(7);
        this.targetCamY = 6.3;
        this.targetCamZ = isNarrow ? 17.4 : 14.2;
        this.targetLookY = 4.7;
        this.triggerSkyLanterns(true);
      } else if (mode === 'fortune') {
        this.targetCamY = 5.8;
        this.targetCamZ = isNarrow ? 17.8 : 14.8;
        this.targetLookY = 4.6;
      }
    }

    triggerSkyLanterns(active) {
      this.skyLanternActive = Boolean(active);
      this.skyLanterns.forEach((item, idx) => {
        if (active) {
          item.group.visible = true;
          if (item.group.position.y > 14 || item.group.position.y < -2) {
            item.group.position.y = -1 - (idx % 9) * 0.9;
          }
        } else {
          item.group.visible = false;
        }
      });
    }

    _animate() {
      if (this.disposed) return;
      this.rafId = global.requestAnimationFrame(() => this._animate());
      if (!this.renderer || !this.scene || !this.camera) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      this.userYawOffset += (this.targetYawOffset - this.userYawOffset) * Math.min(1, dt * 6);
      this.userPitchOffset += (this.targetPitchOffset - this.userPitchOffset) * Math.min(1, dt * 6);
      this.userZoomOffset += (this.targetZoomOffset - this.userZoomOffset) * Math.min(1, dt * 6);

      if (!this.isDragging && !this.autoRotatePaused && elapsed - this.lastInteractAt > 6.0) {
        this.autoYaw += dt * 0.068;
      }

      if (this.pagodaGroup) {
        this.pagodaGroup.rotation.y = this.autoYaw + this.userYawOffset;
      }

      // 真实 GLB 加载完成后的平滑缩放淡入与占位塔退场
      if (this.isFadingInGlb && this.glbGroup) {
        this.glbFadeProgress = Math.min(1, this.glbFadeProgress + dt * 1.55);
        const ease = 1 - Math.pow(1 - this.glbFadeProgress, 3);
        this.glbGroup.scale.setScalar(0.96 + ease * 0.04);
        if (this.proceduralGroup) {
          this.proceduralGroup.scale.setScalar(Math.max(0.01, 1 - ease * 0.99));
          if (this.glbFadeProgress >= 1) {
            this.proceduralGroup.visible = false;
            this.proceduralGroup.scale.setScalar(1);
          }
        }
        if (this.glbFadeProgress >= 1) {
          this.isFadingInGlb = false;
        }
      }

      const camLerp = Math.min(1, dt * 3.4);
      this.currentCamY += (this.targetCamY + this.userPitchOffset - this.currentCamY) * camLerp;
      this.currentCamZ += (this.targetCamZ + this.userZoomOffset - this.currentCamZ) * camLerp;
      this.currentLookY += (this.targetLookY - this.currentLookY) * camLerp;
      this.camera.position.set(0, Math.max(1.2, this.currentCamY), Math.max(5.5, this.currentCamZ));
      this.camera.lookAt(0, this.currentLookY, 0);

      // 一念堂红灯笼与香炉常亮暖光微呼吸
      if (this.courtyardLight) {
        this.courtyardLight.intensity = 1.24 + Math.sin(elapsed * 2.8) * 0.16;
      }

      // 夜空繁星轻烁与远云缓慢漂浮
      if (this.starField) {
        this.starField.material.opacity = 0.68 + Math.sin(elapsed * 1.35) * 0.14;
        this.starField.rotation.y = elapsed * 0.004;
      }
      for (let i = 0; i < this.skyClouds.length; i++) {
        const cl = this.skyClouds[i];
        cl.sprite.position.x = cl.baseX + Math.sin(elapsed * 0.06 + i * 2.1) * 3.2;
      }

      // 门前红灯笼穗子轻摆
      for (let i = 0; i < this.lanternTassels.length; i++) {
        const t = this.lanternTassels[i];
        t.pivot.rotation.z = Math.sin(elapsed * 2.2 + t.phase) * 0.12;
      }

      // 香炉袅袅青烟盘旋上升
      for (let i = 0; i < this.incenseSmoke.length; i++) {
        const sm = this.incenseSmoke[i];
        sm.progress = (sm.progress + dt * sm.speed) % 1.0;
        const p = sm.progress;
        sm.sprite.position.y = 1.18 + p * 2.15;
        sm.sprite.position.x = Math.sin(elapsed * 1.1 + sm.phase + p * 4.2) * sm.swayAmp * (0.35 + p);
        sm.sprite.position.z = Math.cos(elapsed * 0.9 + sm.phase + p * 3.4) * sm.swayAmp * 0.65 * p;
        const sSize = 0.24 + p * 0.65;
        sm.sprite.scale.set(sSize, sSize, 1);
        const fadeIn = Math.min(1, p * 4.5);
        const fadeOut = Math.max(0, 1 - Math.pow(p, 1.6));
        sm.sprite.material.opacity = fadeIn * fadeOut * 0.42;
      }

      // 庭院古树与夜樱微风轻拂
      for (let i = 0; i < this.treeCrowns.length; i++) {
        const tr = this.treeCrowns[i];
        const amp = tr.swayAmp !== undefined ? tr.swayAmp : 0.022;
        tr.group.rotation.z = Math.sin(elapsed * 1.15 + tr.phase) * amp;
        tr.group.rotation.x = Math.cos(elapsed * 0.95 + tr.phase) * (amp * 0.72);
      }

      // 占位程序化塔风铃与窗户联动
      for (let i = 0; i < this.cornerBells.length; i++) {
        const b = this.cornerBells[i];
        b.pivot.rotation.z = Math.sin(elapsed * 2.1 + b.phase) * 0.14;
      }

      // 7 层心灯强度、脉冲与两盏共享塔身动态点光源联动
      let lowSumY = 0;
      let lowSumW = 0;
      let highSumY = 0;
      let highSumW = 0;

      for (let i = 0; i < this.tierEffects.length; i++) {
        const fx = this.tierEffects[i];
        fx.currentIntensity += (fx.targetIntensity - fx.currentIntensity) * Math.min(1, dt * 4.5);
        if (fx.pulse > 0) {
          fx.pulse = Math.max(0, fx.pulse - dt * 1.25);
        }
        const flicker = fx.targetIntensity > 0.2 ? 0.92 + Math.sin(elapsed * 3.6 + i * 1.1) * 0.08 : 1;
        const val = fx.currentIntensity * flicker + fx.pulse * 0.65;

        if (i < 3 && fx.currentIntensity > 0.06) {
          lowSumY += fx.centerY * val;
          lowSumW += val;
        } else if (i >= 3 && fx.currentIntensity > 0.06) {
          highSumY += fx.centerY * val;
          highSumW += val;
        }

        fx.ringMat.opacity = val > 0.12 ? Math.min(0.85, val * 0.5) : 0;
        fx.auraSprite.material.opacity = val > 0.12 ? Math.min(0.62, 0.14 + val * 0.28) : 0.015;

        for (let c = 0; c < fx.cornerOrbs.length; c++) {
          const orb = fx.cornerOrbs[c];
          orb.sprite.material.opacity = val > 0.12 ? Math.min(0.98, val * 0.85) : 0;
          orb.sprite.position.y = orb.baseY + Math.sin(elapsed * 2.2 + orb.phase) * 0.08;
        }

        if (this.tiers[i]) {
          this.tiers[i].winMat.emissiveIntensity = 0.05 + val * 1.5;
        }
      }

      if (this.pagodaLowerLight) {
        const targetLowY = lowSumW > 0.05 ? lowSumY / lowSumW : 3.6;
        const targetLowInt = lowSumW > 0.05 ? Math.min(2.4, 0.75 + lowSumW * 0.52) : 0;
        this.pagodaLowerLight.position.y += (targetLowY - this.pagodaLowerLight.position.y) * Math.min(1, dt * 5);
        this.pagodaLowerLight.intensity += (targetLowInt - this.pagodaLowerLight.intensity) * Math.min(1, dt * 5);
      }
      if (this.pagodaUpperLight) {
        const targetHighY = highSumW > 0.05 ? highSumY / highSumW : 7.2;
        const targetHighInt = highSumW > 0.05 ? Math.min(2.8, 0.8 + highSumW * 0.45) : 0;
        this.pagodaUpperLight.position.y += (targetHighY - this.pagodaUpperLight.position.y) * Math.min(1, dt * 5);
        this.pagodaUpperLight.intensity += (targetHighInt - this.pagodaUpperLight.intensity) * Math.min(1, dt * 5);
      }

      // 点灯瞬间飞升金色星火粒子
      if (this.sparkGeo && this.ignitionSparks.length) {
        const posArr = this.sparkGeo.attributes.position.array;
        let dirty = false;
        for (let i = 0; i < this.ignitionSparks.length; i++) {
          const sp = this.ignitionSparks[i];
          if (sp.life <= 0) continue;
          sp.life -= dt;
          if (sp.life <= 0) {
            posArr[i * 3 + 1] = -99;
          } else {
            posArr[i * 3] += sp.vx * dt;
            posArr[i * 3 + 1] += sp.vy * dt;
            posArr[i * 3 + 2] += sp.vz * dt;
            sp.vy -= 0.45 * dt;
          }
          dirty = true;
        }
        if (dirty) {
          this.sparkGeo.attributes.position.needsUpdate = true;
        }
      }

      // 塔刹明珠与金色光柱
      if (this.spireOrb) {
        const litTop = this.litMaxTier >= 7 ? 1 : 0.18;
        this.spireOrb.material.opacity = 0.28 + litTop * (0.62 + Math.sin(elapsed * 3.2) * 0.1);
      }
      if (this.spireBeam) {
        const targetBeam = this.litMaxTier >= 7 ? 0.58 : 0;
        this.spireBeam.material.opacity += (targetBeam - this.spireBeam.material.opacity) * Math.min(1, dt * 2.2);
      }

      if (this.goldDust) {
        const pos = this.goldDust.geometry.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i + 1] += dt * 0.32;
          pos[i] += Math.sin(elapsed * 0.7 + i) * dt * 0.08;
          if (pos[i + 1] > 13.5) pos[i + 1] = -0.8;
        }
        this.goldDust.geometry.attributes.position.needsUpdate = true;
      }

      if (this.sakuraPetals) {
        const pos = this.sakuraPetals.geometry.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i + 1] -= dt * 0.48;
          pos[i] += Math.sin(elapsed * 1.15 + i * 0.7) * dt * 0.36;
          pos[i + 2] += Math.cos(elapsed * 0.85 + i * 0.5) * dt * 0.18;
          if (pos[i + 1] < -0.5) pos[i + 1] = 13.5;
        }
        this.sakuraPetals.geometry.attributes.position.needsUpdate = true;
      }

      if (this.skyLanternActive) {
        for (let i = 0; i < this.skyLanterns.length; i++) {
          const item = this.skyLanterns[i];
          item.group.position.y += dt * item.speed;
          item.group.position.x = item.baseX + Math.sin(elapsed * item.swaySpeed + item.phase) * 0.35;
          item.group.rotation.y += dt * 0.4;
          if (item.group.position.y > 14.5) item.group.position.y = -1.2;
        }
      }

      // 载着友人心愿升空的祈福天灯
      for (let i = this.wishLanterns.length - 1; i >= 0; i--) {
        const wl = this.wishLanterns[i];
        wl.group.position.y += dt * wl.speed;
        wl.group.position.x = wl.baseX + Math.sin(elapsed * wl.swaySpeed + wl.phase) * 0.42;
        if (wl.group.position.y > 15.5) {
          this._disposeWishLantern(wl);
          this.wishLanterns.splice(i, 1);
        }
      }

      this.renderer.render(this.scene, this.camera);
    }

    dispose() {
      this.disposed = true;
      if (this.rafId) global.cancelAnimationFrame(this.rafId);
      if (this._resizeHandler) global.removeEventListener('resize', this._resizeHandler);
      while (this.wishLanterns.length) {
        this._disposeWishLantern(this.wishLanterns.pop());
      }
      if (this.renderer) {
        this.renderer.dispose();
        if (this.renderer.domElement && this.renderer.domElement.parentNode) {
          this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
        }
      }
    }
  }

  global.JimingPagodaScene = JimingPagodaScene;
})(window);
