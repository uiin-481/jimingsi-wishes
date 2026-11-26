(function (global) {
  'use strict';

  const DEFAULT_SLIP_SAMPLES = [
    '愿往后日子平安顺遂，所有期待都有回响',
    '愿每天都睡个好觉，不被琐事内耗，自在快乐',
    '愿我们下次再相聚南京，一起吃顿喜欢的大餐'
  ];

  const TIER_CN = ['一', '二', '三', '四', '五', '六', '七'];

  let siteData = global.loadJimingSiteData();
  let audio = new global.JimingAudioEngine(siteData.audio);
  let scene3d = null;

  let currentStage = 'bell';
  let litMaxTier = 0;
  let viewingTier = 1;
  let currentFortune = null;
  let isShakingFortune = false;
  let lastShakeAt = 0;
  let toastTimer = null;
  let motionListening = false;
  let autoRotateEnabled = true;
  let wishLanternCursor = 0;
  let launchedFinaleWishes = false;
  let pendingCustomGlb = null;
  let isBooting3D = false;

  let userWishes = loadOrInitWishes();

  const $ = (id) => document.getElementById(id);

  function isTouchDevice() {
    return Boolean(
      (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ||
        'ontouchstart' in global ||
        (global.navigator && global.navigator.maxTouchPoints > 0)
    );
  }

  function getActiveWishText(idx) {
    const st = (userWishes && userWishes.slips && userWishes.slips[idx]) || {};
    return (st.text || '').trim() || DEFAULT_SLIP_SAMPLES[idx % DEFAULT_SLIP_SAMPLES.length] || '岁岁平安，得偿所愿';
  }

  function loadOrInitWishes() {
    const saved = global.loadUserWishes();
    if (saved && Array.isArray(saved.slips) && saved.slips.length === 3) {
      return saved;
    }
    return {
      slips: [
        { text: '', stamped: false },
        { text: '', stamped: false },
        { text: '', stamped: false }
      ],
      completedAt: 0
    };
  }

  function showToast(msg, duration = 2400) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      el.classList.remove('is-visible');
    }, duration);
  }

  function triggerFlash(duration = 560) {
    const el = $('transitionFlash');
    if (!el) return;
    el.classList.add('is-flashing');
    global.setTimeout(() => {
      el.classList.remove('is-flashing');
    }, duration);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 压缩用户上传的本地合照，避免超出 localStorage 容量
  function compressImageFile(file, maxEdge = 1200, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('解析图片失败'));
        img.onload = () => {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxEdge || h > maxEdge) {
            if (w >= h) {
              h = Math.round((h * maxEdge) / w);
              w = maxEdge;
            } else {
              w = Math.round((w * maxEdge) / h);
              h = maxEdge;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // =========================================================
  // 阶段切换与 3D 联动
  // =========================================================
  function setStage(nextStage) {
    const validStages = ['bell', 'pagoda', 'wishes', 'finale', 'fortune'];
    if (!validStages.includes(nextStage)) nextStage = 'bell';
    currentStage = nextStage;

    document.querySelectorAll('.stage-panel').forEach((panel) => {
      const active = panel.id === 'stage-' + nextStage;
      panel.classList.toggle('is-active', active);
      if (active) panel.scrollTop = 0;
    });

    document.querySelectorAll('.stage-nav .nav-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-stage') === nextStage);
    });

    if (nextStage === 'pagoda') {
      document.querySelectorAll('.pagoda-view-bar [data-cam]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-cam') === 'overview');
      });
    }

    if (nextStage === 'finale') {
      litMaxTier = 7;
      viewingTier = 7;
      const wrap = $('keepsakeCardWrap');
      if (wrap) wrap.classList.remove('is-hidden-for-sky');
      const toggleBtn = $('btnToggleCardView');
      if (toggleBtn) toggleBtn.textContent = '收起卡片 · 欣赏满塔心灯';
      renderKeepsakeCard();
      if (!launchedFinaleWishes && scene3d && typeof scene3d.spawnWishLantern === 'function') {
        launchedFinaleWishes = true;
        [0, 1, 2].forEach((idx) => {
          global.setTimeout(() => {
            if (scene3d && currentStage === 'finale') {
              scene3d.spawnWishLantern(getActiveWishText(idx));
            }
          }, idx * 480);
        });
      }
    }

    if (nextStage === 'pagoda') {
      renderPagodaTierUI();
    }

    if (nextStage === 'wishes') {
      renderWishSlips();
    }

    if (scene3d) {
      scene3d.setStageMode(nextStage);
      if (nextStage === 'finale') {
        scene3d.setLitUpTo(7);
      }
    }
  }

  // =========================================================
  // 元信息与音频按钮同步
  // =========================================================
  function applyMetaToDOM() {
    const m = siteData.meta || {};
    document.title = m.pageTitle || '03 雞鳴寺 · 愿有回响 | 心燈長明';
    if ($('brandText')) $('brandText').textContent = m.topBrand || '03 雞鳴寺 · 心燈長明';
    if ($('plaqueText')) $('plaqueText').textContent = m.plaqueText || '鷄鳴香海';
    const touch = isTouchDevice();
    if ($('bellTapHint')) {
      const rawHint = (m.tapHint || '').trim();
      const desktopDefault = '轻触风铃 · 或按空格键叩响许愿';
      $('bellTapHint').textContent =
        !touch && (!rawHint || rawHint === '轻触风铃 · 或摇晃手机叩响许愿')
          ? desktopDefault
          : rawHint || '轻触风铃 · 或摇晃手机叩响许愿';
    }
    if ($('pagodaDragTip')) {
      $('pagodaDragTip').textContent = touch
        ? '左右滑动旋转 · 双指捏合缩放 · 轻点塔层重温或点亮'
        : '左键拖动旋转 · 滚轮缩放 · 点击塔身或按空格键点亮心灯';
    }
    if ($('btnShakeFortune')) {
      $('btnShakeFortune').textContent = touch ? '摇签祈福（支持摇晃手机）' : '点击摇签祈福（或按空格键）';
    }
    if ($('ksEnTitle')) $('ksEnTitle').textContent = `★ ${m.enTitle || 'WISHES & ECHOES'} ★`;
    if ($('ksSubtitle')) $('ksSubtitle').textContent = m.subtitle || '和光同尘';
    if ($('ksLocation')) $('ksLocation').textContent = m.location || '❖ JIMINGSI, NANJING ❖';
    if ($('ksCoords')) $('ksCoords').textContent = m.coords || '32°03′40″N · 118°47′43″E';
    if ($('ksWishCode')) $('ksWishCode').textContent = m.wishCode || '愿笺其叁';
    if ($('ksSignature')) $('ksSignature').textContent = m.signature || '－丙午年·〢〇〢一 芝年－';

    const pf = siteData.photoFrame || {};
    if ($('ksPhotoImg')) {
      $('ksPhotoImg').src = pf.src || pf.fallbackSvg || 'assets/img/pagoda-art.png';
    }
    if ($('ksPhotoCaption')) $('ksPhotoCaption').textContent = pf.caption || '';
    if ($('ksPhotoDate')) $('ksPhotoDate').textContent = pf.dateLabel || '';

    const hasCompleted = Boolean(userWishes && userWishes.completedAt);
    if ($('bellReturningActions')) {
      $('bellReturningActions').hidden = !hasCompleted;
    }
  }

  function updateAudioButtons(state) {
    const zenBtn = $('zenBtn');
    const soundBtn = $('soundBtn');
    if (zenBtn) {
      zenBtn.classList.toggle('is-on', Boolean(state.zenActive));
      zenBtn.setAttribute('aria-pressed', String(Boolean(state.zenActive)));
    }
    if (soundBtn) {
      const active = Boolean(state.bgmEnabled || state.sfxEnabled);
      soundBtn.classList.toggle('is-on', active);
      soundBtn.setAttribute('aria-pressed', String(active));
    }
  }

  // =========================================================
  // 第一幕：青铜风铃
  // =========================================================
  function requestDeviceMotionIfNeeded() {
    if (
      typeof DeviceMotionEvent !== 'undefined' &&
      typeof DeviceMotionEvent.requestPermission === 'function'
    ) {
      DeviceMotionEvent.requestPermission().catch(() => {});
    }
  }

  function bindBellStage() {
    const bellBtn = $('bellTrigger');
    if (!bellBtn) return;

    let entering = false;
    const strikeBell = () => {
      if (entering) return;
      requestDeviceMotionIfNeeded();
      audio.ensureContext();
      audio.tryAutoStartBgm();
      audio.playBronzeBell(1.0, 1.0);

      bellBtn.classList.remove('is-ringing');
      void bellBtn.offsetWidth;
      bellBtn.classList.add('is-ringing');

      const ripples = $('bellRipples');
      if (ripples) {
        ripples.innerHTML = '';
        for (let i = 0; i < 3; i++) {
          global.setTimeout(() => {
            const wave = document.createElement('span');
            wave.className = 'bell-ripple-wave';
            ripples.appendChild(wave);
            global.setTimeout(() => wave.remove(), 1150);
          }, i * 160);
        }
      }

      showToast('风铃轻响 · 愿启心灯');

      if (currentStage === 'bell') {
        entering = true;
        global.setTimeout(() => {
          triggerFlash(520);
          setStage('pagoda');
          entering = false;
        }, 780);
      }
    };

    bellBtn.addEventListener('click', strikeBell);
    bellBtn._strikeBell = strikeBell;

    if ($('btnRevisitCard')) {
      $('btnRevisitCard').addEventListener('click', () => {
        audio.ensureContext();
        audio.tryAutoStartBgm();
        audio.playBronzeBell(1.2, 0.65);
        setStage('finale');
      });
    }
    if ($('btnQuickFortune')) {
      $('btnQuickFortune').addEventListener('click', () => {
        audio.ensureContext();
        audio.tryAutoStartBgm();
        audio.playBronzeBell(1.1, 0.55);
        setStage('fortune');
      });
    }
  }

  // =========================================================
  // 第二幕：3D 七层药师塔逐层点亮
  // =========================================================
  function renderPagodaTierUI() {
    const tiers = siteData.pagodaTiers || [];
    const progressEl = $('tierProgress');
    if (progressEl) {
      progressEl.innerHTML = '';
      for (let i = 1; i <= 7; i++) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'tier-dot';
        if (i <= litMaxTier) dot.classList.add('is-lit');
        if (i === viewingTier) dot.classList.add('is-viewing');
        dot.textContent = TIER_CN[i - 1] || String(i);
        dot.title = (tiers[i - 1] && tiers[i - 1].name) || `第 ${i} 层`;
        dot.addEventListener('click', () => {
          if (i <= litMaxTier) {
            viewingTier = i;
            if (scene3d) scene3d.focusOnTier(i);
            audio.playBronzeBell(0.85 + i * 0.08, 0.45);
            renderPagodaTierUI();
          } else if (i === litMaxTier + 1 && i <= 6) {
            igniteNextTier();
          } else if (i === 7 && litMaxTier >= 6) {
            setStage('wishes');
          } else {
            showToast(`请先点亮前面的心灯（当前至第 ${litMaxTier} 层）`);
          }
        });
        progressEl.appendChild(dot);
      }
    }

    const activeData =
      tiers[Math.max(0, Math.min(tiers.length - 1, (litMaxTier === 0 ? 1 : viewingTier) - 1))] || {};

    if ($('tierBadge')) {
      $('tierBadge').textContent =
        litMaxTier === 0 ? '未启灯 · 七层药师塔' : activeData.name || `第 ${viewingTier} 层`;
    }
    if ($('tierTag')) {
      $('tierTag').textContent =
        litMaxTier === 0 ? '和光同尘 · 待启心灯' : activeData.tag || '';
    }
    if ($('tierPoem')) {
      $('tierPoem').textContent =
        litMaxTier === 0 ? '山门烟雨静，檐角铜铃清。' : activeData.poem || '';
    }
    if ($('tierMsg')) {
      $('tierMsg').textContent =
        litMaxTier === 0
          ? '轻触下方按钮（或向上滑动塔身），自初层起，逐层为你点亮鸡鸣寺药师塔的心灯。'
          : activeData.message || '';
    }

    const prevBtn = $('btnPrevTier');
    const nextBtn = $('btnLightNext');
    if (prevBtn) {
      prevBtn.hidden = !(litMaxTier > 1 && viewingTier > 1);
    }
    if (nextBtn) {
      if (litMaxTier < 6) {
        nextBtn.textContent = `点亮第 ${litMaxTier + 1} 层心灯`;
      } else if (litMaxTier === 6) {
        nextBtn.textContent = '点亮第七层 · 写愿笺其叁';
      } else {
        nextBtn.textContent = '重温心灯纪念卡 →';
      }
    }
  }

  function igniteNextTier() {
    audio.ensureContext();
    audio.tryAutoStartBgm();

    if (litMaxTier < 6) {
      litMaxTier += 1;
      viewingTier = litMaxTier;
      if (scene3d) {
        scene3d.lightTier(litMaxTier);
        scene3d.focusOnTier(litMaxTier);
      }
      audio.playLanternIgnite(litMaxTier);
      renderPagodaTierUI();
      if (litMaxTier === 6) {
        showToast('前六层心灯已亮！第七层待三愿启明');
      }
    } else if (litMaxTier === 6) {
      audio.playBronzeBell(1.35, 0.7);
      viewingTier = 7;
      if (scene3d) scene3d.focusOnTier(7);
      triggerFlash(460);
      global.setTimeout(() => setStage('wishes'), 320);
    } else {
      setStage('finale');
    }
  }

  function bindPagodaStage() {
    if ($('btnLightNext')) {
      $('btnLightNext').addEventListener('click', igniteNextTier);
    }
    if ($('btnPrevTier')) {
      $('btnPrevTier').addEventListener('click', () => {
        if (viewingTier > 1) {
          viewingTier -= 1;
          if (scene3d) scene3d.focusOnTier(viewingTier);
          audio.playBronzeBell(0.85 + viewingTier * 0.08, 0.4);
          renderPagodaTierUI();
        }
      });
    }

    document.querySelectorAll('.pagoda-view-bar [data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-cam') || 'overview';
        document.querySelectorAll('.pagoda-view-bar [data-cam]').forEach((el) => {
          el.classList.toggle('is-active', el === btn);
        });
        if (scene3d && typeof scene3d.setCameraPreset === 'function') {
          scene3d.setCameraPreset(preset);
        }
      });
    });

    if ($('btnToggleRotate')) {
      $('btnToggleRotate').addEventListener('click', () => {
        autoRotateEnabled = !autoRotateEnabled;
        if (scene3d && typeof scene3d.setAutoRotate === 'function') {
          autoRotateEnabled = scene3d.setAutoRotate(autoRotateEnabled);
        }
        const btn = $('btnToggleRotate');
        btn.classList.toggle('is-active', !autoRotateEnabled);
        btn.textContent = autoRotateEnabled ? '暂停旋转' : '继续旋转';
        btn.setAttribute('aria-pressed', String(!autoRotateEnabled));
      });
    }

    if ($('btnTogglePagodaCard')) {
      $('btnTogglePagodaCard').addEventListener('click', () => {
        const dock = $('pagodaBottomDock');
        if (!dock) return;
        const collapsed = dock.classList.toggle('is-collapsed');
        const btn = $('btnTogglePagodaCard');
        btn.classList.toggle('is-active', collapsed);
        btn.textContent = collapsed ? '展开文字' : '收起文字';
        btn.setAttribute('aria-pressed', String(collapsed));
      });
    }

    // 支持在 3D 舞台上「向上轻滑」或「轻点塔身」重温已点亮层或点亮下一层（避开双指捏合）
    const stageEl = $('scene3d');
    if (stageEl) {
      let pDown = null;
      stageEl.addEventListener('pointerdown', (e) => {
        pDown = { x: e.clientX, y: e.clientY, t: Date.now() };
      });
      stageEl.addEventListener('pointerup', (e) => {
        if (!pDown || currentStage !== 'pagoda') return;
        const dx = e.clientX - pDown.x;
        const dy = e.clientY - pDown.y;
        const dt = Date.now() - pDown.t;
        pDown = null;

        if (scene3d && scene3d.wasMultiTouch) return;

        const isSwipeUp = dy < -48 && Math.abs(dy) > Math.abs(dx) * 1.35;
        const isTap = Math.hypot(dx, dy) < 9 && dt < 320;
        if (isTap && scene3d && typeof scene3d.pickTierFromClientPoint === 'function') {
          const hitTier = scene3d.pickTierFromClientPoint(e.clientX, e.clientY);
          if (hitTier !== null && hitTier <= litMaxTier && hitTier > 0) {
            viewingTier = hitTier;
            scene3d.focusOnTier(hitTier);
            audio.playBronzeBell(0.85 + hitTier * 0.08, 0.45);
            renderPagodaTierUI();
            return;
          }
        }
        if (isSwipeUp || isTap) {
          igniteNextTier();
        }
      });
    }
  }

  // =========================================================
  // 第三幕：愿笺其叁 & 愿有回响（3D 翻转）
  // =========================================================
  function renderWishSlips() {
    const grid = $('slipsGrid');
    if (!grid) return;
    const slips = siteData.wishSlips || [];
    grid.innerHTML = '';

    slips.forEach((cfg, idx) => {
      const st = userWishes.slips[idx] || { text: '', stamped: false };
      const wrap = document.createElement('div');
      wrap.className = 'wish-flip-wrap' + (st.stamped ? ' is-flipped' : '');

      const tagsHtml = (cfg.quickTags || [])
        .map(
          (tag) =>
            `<button type="button" class="tag-chip" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`
        )
        .join('');

      wrap.innerHTML = `
        <div class="wish-flip-inner">
          <div class="wish-face wish-face-front">
            <div class="slip-head">
              <span class="slip-title">${escapeHtml(cfg.title || `愿笺其${idx + 1}`)}</span>
              <span class="slip-status">${st.stamped ? '已盖愿印' : '待写心愿'}</span>
            </div>
            <p class="slip-prompt">${escapeHtml(cfg.prompt || '')}</p>
            <textarea class="slip-textarea" placeholder="${escapeHtml(cfg.placeholder || '写下你的心愿…')}">${escapeHtml(st.text || '')}</textarea>
            <div class="quick-tags">${tagsHtml}</div>
            <div class="slip-front-foot">
              <img src="assets/img/seal-yuan.png" alt="愿" class="seal-mini-preview">
              <button type="button" class="btn-stamp-wish">加盖「愿」印 · 听见回响</button>
            </div>
          </div>

          <div class="wish-face wish-face-back">
            <div class="echo-head">
              <span class="echo-kicker">★ WISHES &amp; ECHOES ★</span>
              <button type="button" class="btn-ghost-gold btn-sm btn-flip-front">修改愿望</button>
            </div>
            <h3 class="echo-title">${escapeHtml(cfg.echoTitle || '愿有回响')}</h3>
            <div class="echo-my-wish">
              <span>你的心愿：</span><em class="echo-wish-text">${escapeHtml(st.text || '（待写愿）')}</em>
            </div>
            <p class="echo-content">${escapeHtml(cfg.echoContent || '')}</p>
            <p class="echo-quote">${escapeHtml(cfg.echoQuote || '')}</p>
            <div class="echo-foot">
              <span style="font-size:11px;opacity:0.78;">${escapeHtml(siteData.meta && siteData.meta.recipientName ? '致 ' + siteData.meta.recipientName : '')}</span>
              <img src="assets/img/seal-yuan.png" alt="愿印已盖" class="echo-seal-stamped">
            </div>
          </div>
        </div>
      `;

      const textarea = wrap.querySelector('.slip-textarea');
      const echoWishText = wrap.querySelector('.echo-wish-text');
      const statusBadge = wrap.querySelector('.slip-status');

      textarea.addEventListener('input', () => {
        userWishes.slips[idx].text = textarea.value;
        global.saveUserWishes(userWishes);
      });

      wrap.querySelectorAll('.tag-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const val = chip.getAttribute('data-tag') || '';
          const cur = textarea.value.trim();
          textarea.value = cur ? (cur.includes(val) ? cur : cur + '，' + val) : val;
          userWishes.slips[idx].text = textarea.value;
          global.saveUserWishes(userWishes);
          textarea.focus();
        });
      });

      wrap.querySelector('.btn-stamp-wish').addEventListener('click', () => {
        const val = textarea.value.trim();
        if (!val) {
          showToast('请先写下一句心愿，或点击灵感词条填入');
          textarea.focus();
          return;
        }
        audio.ensureContext();
        audio.tryAutoStartBgm();
        audio.playSealStamp();

        userWishes.slips[idx].text = val;
        userWishes.slips[idx].stamped = true;
        global.saveUserWishes(userWishes);

        if (echoWishText) echoWishText.textContent = val;
        if (statusBadge) statusBadge.textContent = '已盖愿印';
        wrap.classList.add('is-flipped');
        updateWishesCounter();
        showToast(`「${cfg.title}」已盖印封存`);
      });

      wrap.querySelector('.btn-flip-front').addEventListener('click', () => {
        wrap.classList.remove('is-flipped');
      });

      grid.appendChild(wrap);
    });

    updateWishesCounter();
  }

  function updateWishesCounter() {
    const count = userWishes.slips.filter((s) => s && s.stamped).length;
    if ($('wishesStampedCount')) $('wishesStampedCount').textContent = String(count);
    const enterBtn = $('btnEnterFinale');
    if (enterBtn) {
      enterBtn.disabled = count < 3;
      enterBtn.textContent =
        count < 3
          ? `还差 ${3 - count} 张愿笺未盖印`
          : '三愿已成 · 化光入塔点亮第七层心灯';
    }
  }

  function bindWishesStage() {
    if ($('btnQuickFillWishes')) {
      $('btnQuickFillWishes').addEventListener('click', () => {
        const slips = siteData.wishSlips || [];
        let changed = false;
        slips.forEach((cfg, idx) => {
          if (!userWishes.slips[idx].text.trim()) {
            const sample =
              (cfg.quickTags && cfg.quickTags.slice(0, 2).join('，')) ||
              DEFAULT_SLIP_SAMPLES[idx] ||
              '岁岁平安，得偿所愿';
            userWishes.slips[idx].text = sample;
            changed = true;
          }
        });
        if (changed) {
          global.saveUserWishes(userWishes);
          renderWishSlips();
          showToast('已填入示例心愿，你还可以自由修改后盖印');
        } else {
          showToast('三张愿笺都已经有内容啦，点击「加盖愿印」即可翻转');
        }
      });
    }

    if ($('btnEnterFinale')) {
      $('btnEnterFinale').addEventListener('click', () => {
        audio.ensureContext();
        audio.tryAutoStartBgm();
        userWishes.completedAt = Date.now();
        global.saveUserWishes(userWishes);
        applyMetaToDOM();

        litMaxTier = 7;
        audio.playLanternIgnite(7);
        triggerFlash(650);
        global.setTimeout(() => {
          setStage('finale');
          showToast('心灯长明 · 愿有回响');
        }, 320);
      });
    }
  }

  // =========================================================
  // 第四幕：心灯长明 · 纪念卡渲染与高清 PNG 导出
  // =========================================================
  function renderKeepsakeCard() {
    applyMetaToDOM();
    const summaryEl = $('ksWishesSummary');
    if (!summaryEl) return;

    const slipConfigs = siteData.wishSlips || [];
    summaryEl.innerHTML = '';

    slipConfigs.forEach((cfg, idx) => {
      const st = (userWishes.slips && userWishes.slips[idx]) || {};
      const wishText = (st.text || '').trim() || DEFAULT_SLIP_SAMPLES[idx];
      const div = document.createElement('div');
      div.className = 'ks-wish-item';
      div.innerHTML = `
        <div><strong>第${TIER_CN[idx]}愿：</strong>${escapeHtml(wishText)}</div>
        <div class="ks-echo-line">回响：${escapeHtml(cfg.echoQuote || cfg.echoTitle || '')}</div>
      `;
      summaryEl.appendChild(div);
    });
  }

  function loadCanvasImage(src) {
    return new Promise((resolve, reject) => {
      if (!src) {
        reject(new Error('empty src'));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('load failed: ' + src));
      img.src = src;
    });
  }

  // 将白底黑字素材转换为透明底金色文字/纹样（若本身已为透明底素材则直接保留原有透明与金色通道）
  function convertInkToGoldCanvas(img, rgb = [245, 214, 142]) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const idata = g.getImageData(0, 0, c.width, c.height);
    const d = idata.data;
    const totalPixels = d.length / 4;
    let transparentCount = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 250) transparentCount++;
    }
    if (transparentCount > totalPixels * 0.05) {
      return c;
    }
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
      const alpha = Math.max(0, Math.min(1, (0.86 - lum) * 1.75));
      d[i] = rgb[0];
      d[i + 1] = rgb[1];
      d[i + 2] = rgb[2];
      d[i + 3] = Math.round(alpha * 255);
    }
    g.putImageData(idata, 0, 0);
    return c;
  }

  // 去除印章浅米色底，保留红色朱砂印
  function convertSealTransparent(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const idata = g.getImageData(0, 0, c.width, c.height);
    const d = idata.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (lum > 210 && d[i] - d[i + 2] < 38) {
        d[i + 3] = 0;
      }
    }
    g.putImageData(idata, 0, 0);
    return c;
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let line = '';
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawCoverImage(ctx, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width || w;
    const ih = img.naturalHeight || img.height || h;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  function drawOrnateFrame(ctx, W, H, strokeColor, watermarkColor, inset = 38) {
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    const arm = 28;
    const corners = [
      [inset, inset, 1, 1],
      [W - inset, inset, -1, 1],
      [inset, H - inset, 1, -1],
      [W - inset, H - inset, -1, -1]
    ];
    corners.forEach(([cx, cy, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + sx * 10, cy + sy * arm);
      ctx.lineTo(cx + sx * 10, cy + sy * 10);
      ctx.lineTo(cx + sx * arm, cy + sy * 10);
      ctx.stroke();
    });

    // 淡雅七层药师塔剪影水印
    if (watermarkColor) {
      ctx.strokeStyle = watermarkColor;
      ctx.lineWidth = 2;
      const cx = W / 2;
      const topY = H * 0.52;
      ctx.beginPath();
      ctx.moveTo(cx, topY - 46);
      ctx.lineTo(cx, topY);
      for (let i = 0; i < 7; i++) {
        const y = topY + i * 34;
        const halfW = 36 + i * 16;
        ctx.moveTo(cx - halfW, y + 12);
        ctx.quadraticCurveTo(cx, y - 4, cx + halfW, y + 12);
        ctx.lineTo(cx - halfW, y + 12);
        ctx.rect(cx - halfW * 0.56, y + 12, halfW * 1.12, 22);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  async function exportKeepsakePng() {
    showToast('正在绘制高清祈福纪念卡…', 3000);
    const W = 900;
    const H = 1560;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. 朱砂渐变背景
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#720f0c');
    bg.addColorStop(0.55, '#4b0807');
    bg.addColorStop(1, '#290404');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 金粉星点
    ctx.fillStyle = 'rgba(250, 225, 165, 0.35)';
    for (let i = 0; i < 65; i++) {
      const px = ((i * 173) % (W - 60)) + 30;
      const py = ((i * 293) % (H - 60)) + 30;
      ctx.beginPath();
      ctx.arc(px, py, (i % 3) + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 双层金框与回纹角饰
    ctx.strokeStyle = '#dfaf52';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, W - 52, H - 52);
    ctx.strokeStyle = 'rgba(250, 225, 165, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(38, 38, W - 76, H - 76);
    drawOrnateFrame(ctx, W, H, '#f4d58d', 'rgba(250, 225, 165, 0.05)', 38);

    const m = siteData.meta || {};
    const pf = siteData.photoFrame || {};

    // 尝试加载素材图
    const [lotusImg, titleImg, sealImg, photoImg] = await Promise.all([
      loadCanvasImage('assets/img/lotus-top.png').catch(() => null),
      loadCanvasImage('assets/img/title-echoes.png').catch(() => null),
      loadCanvasImage('assets/img/seal-yuan.png').catch(() => null),
      loadCanvasImage(pf.src || pf.fallbackSvg || 'assets/img/pagoda-art.png').catch(() => null)
    ]);

    if (lotusImg) {
      const goldLotus = convertInkToGoldCanvas(lotusImg);
      ctx.drawImage(goldLotus, (W - 240) / 2, 58, 240, 64);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4d58d';
    ctx.font = 'bold 20px "Songti SC", "Noto Serif SC", serif';
    ctx.fillText(`★ ${m.enTitle || 'WISHES & ECHOES'} ★`, W / 2, 152);

    if (titleImg) {
      const goldTitle = convertInkToGoldCanvas(titleImg);
      ctx.drawImage(goldTitle, (W - 340) / 2, 164, 340, 98);
    } else {
      ctx.font = 'bold 64px "Songti SC", serif';
      ctx.fillText(m.title || '愿有回响', W / 2, 232);
    }

    ctx.fillStyle = 'rgba(250, 225, 165, 0.9)';
    ctx.font = '24px "Songti SC", serif';
    ctx.fillText(m.subtitle || '和光同尘', W / 2, 292);

    // 2. 留白框拍立得照片卡片
    const px = 84;
    const py = 324;
    const pw = W - 168;
    const ph = 496;
    ctx.fillStyle = '#f7efe2';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#dfaf52';
    ctx.lineWidth = 3;
    ctx.strokeRect(px, py, pw, ph);

    if (photoImg) {
      drawCoverImage(ctx, photoImg, px + 18, py + 18, pw - 36, ph - 104);
    }
    ctx.fillStyle = '#461c15';
    ctx.font = '25px "JimingHand", "Songti SC", serif';
    ctx.fillText(pf.caption || '', W / 2, py + ph - 46);
    ctx.fillStyle = '#8b5946';
    ctx.font = '18px "Songti SC", serif';
    ctx.fillText(pf.dateLabel || '', W / 2, py + ph - 16);

    // 3. 地理坐标 + [愿] 字印章
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fae1a5';
    ctx.font = 'bold 22px "Songti SC", serif';
    ctx.fillText(m.location || '❖ JIMINGSI, NANJING ❖', 90, 882);
    ctx.fillStyle = 'rgba(250, 225, 165, 0.8)';
    ctx.font = '20px "Songti SC", serif';
    ctx.fillText(m.coords || '32°03′40″N · 118°47′43″E', 90, 916);
    ctx.fillStyle = '#ffe59c';
    ctx.font = '32px "JimingHand", "Songti SC", serif';
    ctx.fillText(m.wishCode || '愿笺其叁', 90, 958);

    if (sealImg) {
      ctx.fillStyle = 'rgba(246, 237, 224, 0.94)';
      ctx.fillRect(W - 196, 856, 106, 106);
      ctx.strokeStyle = '#e0b458';
      ctx.lineWidth = 2;
      ctx.strokeRect(W - 196, 856, 106, 106);
      const cleanSeal = convertSealTransparent(sealImg);
      ctx.drawImage(cleanSeal, W - 188, 864, 90, 90);
    }

    // 4. 三愿与回响框
    let cursorY = 996;
    const slipConfigs = siteData.wishSlips || [];
    slipConfigs.forEach((cfg, idx) => {
      const st = (userWishes.slips && userWishes.slips[idx]) || {};
      const wishText = (st.text || '').trim() || DEFAULT_SLIP_SAMPLES[idx];

      ctx.fillStyle = 'rgba(24, 4, 4, 0.45)';
      ctx.fillRect(84, cursorY, W - 168, 138);
      ctx.strokeStyle = 'rgba(235, 191, 102, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(84, cursorY, W - 168, 138);

      ctx.fillStyle = '#ffe39d';
      ctx.font = 'bold 21px "Songti SC", serif';
      const wishLines = wrapCanvasText(ctx, `第${TIER_CN[idx]}愿：${wishText}`, W - 216);
      wishLines.slice(0, 2).forEach((ln, li) => {
        ctx.fillText(ln, 106, cursorY + 38 + li * 30);
      });

      ctx.fillStyle = 'rgba(246, 222, 174, 0.85)';
      ctx.font = '20px "JimingHand", "Songti SC", serif';
      const echoStr = `回响：${cfg.echoQuote || cfg.echoTitle || ''}`;
      ctx.fillText(echoStr.slice(0, 36), 106, cursorY + 114);

      cursorY += 154;
    });

    // 5. 底部落款
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fae1a5';
    ctx.font = '24px "Songti SC", serif';
    ctx.fillText(m.signature || '－丙午年·〢〇〢一 芝年－', W / 2, H - 64);

    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = '鸡鸣寺_心灯长明_纪念卡.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('已生成并保存高清祈福纪念卡');
    } catch (err) {
      showToast('导出失败：请通过本地启动脚本或网页链接打开以允许图片导出', 3500);
    }
  }

  function bindFinaleStage() {
    if ($('btnToggleCardView')) {
      $('btnToggleCardView').addEventListener('click', () => {
        const wrap = $('keepsakeCardWrap');
        if (!wrap) return;
        const hidden = wrap.classList.toggle('is-hidden-for-sky');
        $('btnToggleCardView').textContent = hidden
          ? '展开祈福纪念卡'
          : '收起卡片 · 欣赏满塔心灯';
      });
    }

    if ($('btnSpawnMoreLanterns')) {
      $('btnSpawnMoreLanterns').addEventListener('click', () => {
        audio.ensureContext();
        audio.playBronzeBell(1.42, 0.5);
        const wishText = getActiveWishText(wishLanternCursor % 3);
        wishLanternCursor += 1;
        if (scene3d) {
          scene3d.triggerSkyLanterns(true);
          if (typeof scene3d.spawnWishLantern === 'function') {
            scene3d.spawnWishLantern(wishText);
          }
        }
        const shortWish = Array.from(wishText).slice(0, 8).join('');
        showToast(`「${shortWish}」随天灯升空 🏮`);
      });
    }

    if ($('ksQuickPhotoInput')) {
      $('ksQuickPhotoInput').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await compressImageFile(file, 1200, 0.85);
          siteData.photoFrame.src = dataUrl;
          global.saveJimingSiteData(siteData);
          applyMetaToDOM();
          showToast('留白框合照已更新');
        } catch (err) {
          showToast('图片处理失败，请重试');
        }
        e.target.value = '';
      });
    }

    if ($('btnSavePoster')) {
      $('btnSavePoster').addEventListener('click', exportKeepsakePng);
    }

    if ($('btnGoFortune')) {
      $('btnGoFortune').addEventListener('click', () => setStage('fortune'));
    }

    if ($('btnShareLink')) {
      $('btnShareLink').addEventListener('click', async () => {
        const url = `${global.location.origin}${global.location.pathname}`;
        let copied = false;
        try {
          if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
            await global.navigator.clipboard.writeText(url);
            copied = true;
          }
        } catch (_) {}
        if (!copied) {
          try {
            const ta = document.createElement('textarea');
            ta.value = url;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            ta.remove();
          } catch (_) {}
        }
        showToast(copied ? '网址已复制，快分享给朋友们吧！' : '请直接复制浏览器地址栏链接分享', 2800);
      });
    }

    if ($('btnReplayRitual')) {
      $('btnReplayRitual').addEventListener('click', () => {
        global.clearUserWishes();
        userWishes = loadOrInitWishes();
        litMaxTier = 0;
        viewingTier = 1;
        wishLanternCursor = 0;
        launchedFinaleWishes = false;
        if (scene3d) scene3d.setLitUpTo(0);
        applyMetaToDOM();
        setStage('bell');
        showToast('已重置心愿，请再次叩响风铃');
      });
    }
  }

  // =========================================================
  // 彩蛋模式：赛博鸡鸣寺 · 每日吉签
  // =========================================================
  function showFortuneCard(fortune) {
    currentFortune = fortune;
    if (!fortune) return;
    if ($('frNum')) $('frNum').textContent = fortune.number || '第壹签';
    if ($('frRank')) $('frRank').textContent = fortune.rank || '上上签';
    if ($('frTitle')) $('frTitle').textContent = fortune.title || '';
    if ($('frPoem')) $('frPoem').textContent = fortune.poem || '';
    if ($('frMeaning')) $('frMeaning').textContent = fortune.meaning || '';
    if ($('frYi')) $('frYi').textContent = fortune.yi || '';
    if ($('frJi')) $('frJi').textContent = fortune.ji || '';

    if ($('tubeArea')) $('tubeArea').hidden = true;
    if ($('fortuneResultCard')) $('fortuneResultCard').hidden = false;
  }

  function shakeAndDrawFortune() {
    if (isShakingFortune) return;
    const pool = siteData.dailyFortunes || [];
    if (!pool.length) return;

    requestDeviceMotionIfNeeded();
    audio.ensureContext();
    audio.tryAutoStartBgm();

    isShakingFortune = true;
    if ($('tubeArea')) $('tubeArea').hidden = false;
    if ($('fortuneResultCard')) $('fortuneResultCard').hidden = true;

    const tubeBtn = $('fortuneTubeBtn');
    if (tubeBtn) {
      tubeBtn.classList.remove('is-popping');
      tubeBtn.classList.add('is-shaking');
    }
    audio.playBambooShake();

    global.setTimeout(() => {
      if (tubeBtn) {
        tubeBtn.classList.remove('is-shaking');
        tubeBtn.classList.add('is-popping');
      }
      audio.playFortuneReveal();

      let picked = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && currentFortune && picked.number === currentFortune.number) {
        picked = pool[(pool.indexOf(picked) + 1) % pool.length];
      }
      const todayStr = new Date().toISOString().slice(0, 10);
      global.saveTodayFortune({ date: todayStr, fortune: picked });

      global.setTimeout(() => {
        showFortuneCard(picked);
        isShakingFortune = false;
      }, 420);
    }, 760);
  }

  async function exportFortunePng() {
    if (!currentFortune) return;
    showToast('正在生成今日吉签卡…');
    const W = 760;
    const H = 1120;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#6a0e0b');
    bg.addColorStop(1, '#2b0405');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 宣纸内签卡
    ctx.fillStyle = '#faf1e2';
    ctx.fillRect(46, 54, W - 92, H - 108);
    ctx.strokeStyle = '#d39f45';
    ctx.lineWidth = 4;
    ctx.strokeRect(46, 54, W - 92, H - 108);
    ctx.strokeStyle = 'rgba(130, 22, 18, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(62, 70, W - 124, H - 140);
    drawOrnateFrame(ctx, W, H, '#c88c34', 'rgba(130, 22, 18, 0.055)', 62);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b1713';
    ctx.font = '22px "Songti SC", serif';
    ctx.fillText('❖ 南京鸡鸣寺 · 赛博灵签 ❖', W / 2, 128);

    ctx.font = 'bold 28px "Songti SC", serif';
    ctx.fillText(`${currentFortune.number} · ${currentFortune.rank}`, W / 2, 188);

    ctx.fillStyle = '#4e0a08';
    ctx.font = 'bold 54px "Songti SC", serif';
    ctx.fillText(currentFortune.title || '', W / 2, 276);

    ctx.fillStyle = '#7c1411';
    ctx.font = '32px "JimingHand", "Songti SC", serif';
    const poemLines = wrapCanvasText(ctx, currentFortune.poem || '', W - 180);
    poemLines.forEach((ln, idx) => {
      ctx.fillText(ln, W / 2, 360 + idx * 50);
    });

    ctx.strokeStyle = 'rgba(130, 22, 18, 0.25)';
    ctx.beginPath();
    ctx.moveTo(110, 490);
    ctx.lineTo(W - 110, 490);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#3a1a15';
    ctx.font = '25px "Songti SC", serif';
    const meanLines = wrapCanvasText(ctx, currentFortune.meaning || '', W - 180);
    meanLines.forEach((ln, idx) => {
      ctx.fillText(ln, 96, 554 + idx * 42);
    });

    ctx.fillStyle = 'rgba(124, 20, 17, 0.08)';
    ctx.fillRect(92, 770, W - 184, 150);
    ctx.fillStyle = '#6e100d';
    ctx.font = 'bold 22px "Songti SC", serif';
    ctx.fillText(`【今日宜】${currentFortune.yi || ''}`, 118, 828);
    ctx.fillStyle = '#5a423a';
    ctx.fillText(`【今日避】${currentFortune.ji || ''}`, 118, 882);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b5946';
    ctx.font = '20px "Songti SC", serif';
    ctx.fillText((siteData.meta && siteData.meta.signature) || '－丙午年·〢〇〢一 芝年－', W / 2, H - 102);

    try {
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `鸡鸣寺_${currentFortune.number || '今日吉签'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('今日吉签卡已保存');
    } catch (_) {
      showToast('保存吉签卡失败');
    }
  }

  function bindFortuneStage() {
    if ($('fortuneTubeBtn')) {
      $('fortuneTubeBtn').addEventListener('click', shakeAndDrawFortune);
    }
    if ($('btnShakeFortune')) {
      $('btnShakeFortune').addEventListener('click', shakeAndDrawFortune);
    }
    if ($('btnDrawAgain')) {
      $('btnDrawAgain').addEventListener('click', () => {
        if ($('tubeArea')) $('tubeArea').hidden = false;
        if ($('fortuneResultCard')) $('fortuneResultCard').hidden = true;
        shakeAndDrawFortune();
      });
    }
    if ($('btnSaveFortuneImg')) {
      $('btnSaveFortuneImg').addEventListener('click', exportFortunePng);
    }
  }

  // =========================================================
  // 摇晃手机监听 & 顶部导航 & 快速编辑弹窗
  // =========================================================
  function bindShakeListener() {
    if (motionListening || typeof global.DeviceMotionEvent === 'undefined') return;
    motionListening = true;
    let lastX = null;
    let lastY = null;
    let lastZ = null;

    global.addEventListener('devicemotion', (ev) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;
      if (lastX !== null) {
        const delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
        const now = Date.now();
        if (delta > 28 && now - lastShakeAt > 1400) {
          lastShakeAt = now;
          if (currentStage === 'bell' && $('bellTrigger') && $('bellTrigger')._strikeBell) {
            $('bellTrigger')._strikeBell();
          } else if (currentStage === 'fortune') {
            shakeAndDrawFortune();
          }
        }
      }
      lastX = x;
      lastY = y;
      lastZ = z;
    });
  }

  function openQuickEditModal() {
    const modal = $('quickEditModal');
    if (!modal) return;
    if ($('qeSignature')) $('qeSignature').value = (siteData.meta && siteData.meta.signature) || '';
    if ($('qeCaption')) $('qeCaption').value = (siteData.photoFrame && siteData.photoFrame.caption) || '';
    modal.hidden = false;
  }

  function closeQuickEditModal() {
    const modal = $('quickEditModal');
    if (modal) modal.hidden = true;
  }

  function bindTopAndModalControls() {
    document.querySelectorAll('.stage-nav .nav-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.ensureContext();
        audio.tryAutoStartBgm();
        setStage(btn.getAttribute('data-stage'));
      });
    });

    if ($('zenBtn')) {
      $('zenBtn').addEventListener('click', () => {
        audio.ensureContext();
        const active = audio.toggleZenNoise();
        showToast(active ? '已开启古寺听风 · 细雨铜铃' : '已关闭古寺听风');
      });
    }

    if ($('soundBtn')) {
      $('soundBtn').addEventListener('click', () => {
        audio.ensureContext();
        const playing = audio.toggleBgm();
        showToast(playing ? '背景音乐已开启' : '背景音乐已暂停');
      });
    }

    if ($('editBtn')) {
      $('editBtn').addEventListener('click', openQuickEditModal);
    }
    if ($('qeCloseBtn')) {
      $('qeCloseBtn').addEventListener('click', closeQuickEditModal);
    }
    if ($('quickEditModal')) {
      $('quickEditModal').addEventListener('click', (e) => {
        if (e.target === $('quickEditModal')) closeQuickEditModal();
      });
    }

    if ($('qePhotoFile')) {
      $('qePhotoFile').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          siteData.photoFrame.src = await compressImageFile(file, 1200, 0.85);
          global.saveJimingSiteData(siteData);
          applyMetaToDOM();
          showToast('合照已更换并立即生效');
        } catch (_) {
          showToast('图片解析失败');
        }
        e.target.value = '';
      });
    }

    if ($('qeClearPhoto')) {
      $('qeClearPhoto').addEventListener('click', () => {
        siteData.photoFrame.src = '';
        global.saveJimingSiteData(siteData);
        applyMetaToDOM();
        showToast('已恢复默认鸡鸣寺插画');
      });
    }

    if ($('qeSaveBtn')) {
      $('qeSaveBtn').addEventListener('click', () => {
        if ($('qeSignature')) siteData.meta.signature = $('qeSignature').value.trim();
        if ($('qeCaption')) siteData.photoFrame.caption = $('qeCaption').value.trim();
        global.saveJimingSiteData(siteData);
        applyMetaToDOM();
        closeQuickEditModal();
        showToast('已保存当前修改');
      });
    }
  }

  // 接收来自 studio.html 的实时预览消息
  function bindStudioBridge() {
    global.addEventListener('message', (e) => {
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'jiming-sync-data' && msg.data) {
        siteData = msg.data;
        audio.updateConfig(siteData.audio);
        applyMetaToDOM();
        renderPagodaTierUI();
        renderWishSlips();
        renderKeepsakeCard();
      } else if (msg.type === 'jiming-goto-stage' && msg.stage) {
        if (msg.stage === 'pagoda' && litMaxTier === 0) {
          litMaxTier = 1;
          viewingTier = 1;
          if (scene3d) scene3d.lightTier(1);
        }
        setStage(msg.stage);
      } else if (msg.type === 'jiming-load-custom-glb') {
        const payload = msg.buffer ? msg.buffer : msg.url || null;
        if (!payload) return;
        if (scene3d) {
          scene3d.loadModel(payload);
        } else {
          pendingCustomGlb = payload;
        }
      }
    });
  }

  function setupAdminVisibility(params) {
    const editBtn = $('editBtn');
    if (!editBtn) return;

    const host = (global.location && global.location.hostname) || '';
    const isLocal =
      global.location.protocol === 'file:' ||
      host === '127.0.0.1' ||
      host === 'localhost' ||
      host === '::1';
    const inIframe = (() => {
      try {
        return global.self !== global.top;
      } catch (_) {
        return true;
      }
    })();
    const hasAdminFlag = params.get('admin') === '1' || params.get('edit') === '1';
    editBtn.hidden = !(isLocal || inIframe || hasAdminFlag);

    // 线上访问时连点左上角品牌 5 次即可秘密唤出编辑与导出入口
    const brand = $('topBrand');
    if (brand && editBtn.hidden) {
      let clicks = 0;
      let timer = null;
      brand.addEventListener('click', () => {
        clicks += 1;
        if (timer) global.clearTimeout(timer);
        timer = global.setTimeout(() => {
          clicks = 0;
        }, 2500);
        if (clicks >= 5) {
          clicks = 0;
          editBtn.hidden = false;
          showToast('已解锁编辑与导出入口');
        }
      });
    }
  }

  function bindKeyboardShortcuts() {
    global.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const modal = $('quickEditModal');
      if (modal && !modal.hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeQuickEditModal();
        }
        return;
      }

      if (e.key === ' ' || e.key === 'Spacebar') {
        if (tag === 'BUTTON') return;
        if (currentStage === 'bell' && $('bellTrigger') && $('bellTrigger')._strikeBell) {
          e.preventDefault();
          $('bellTrigger')._strikeBell();
        } else if (currentStage === 'pagoda') {
          e.preventDefault();
          igniteNextTier();
        } else if (currentStage === 'fortune') {
          e.preventDefault();
          shakeAndDrawFortune();
        }
      } else if (currentStage === 'pagoda' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        if (litMaxTier < 1) return;
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const maxReach = Math.min(7, litMaxTier);
        const nextTier = Math.max(1, Math.min(maxReach, viewingTier + delta));
        if (nextTier !== viewingTier) {
          viewingTier = nextTier;
          if (scene3d) scene3d.focusOnTier(viewingTier);
          audio.playBronzeBell(0.85 + viewingTier * 0.08, 0.4);
          renderPagodaTierUI();
        }
      }
    });
  }

  const ASSET_VERSION = '20261126c';

  function loadScriptsOrdered(urls, onStep) {
    const total = urls.length;
    if (!total) return Promise.resolve();
    const host = document.body || document.head || document.documentElement;
    let done = 0;
    const tasks = urls.map((src) => {
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = () => {
          done += 1;
          if (typeof onStep === 'function') onStep(done, total, src);
          resolve(src);
        };
        s.onerror = () => reject(new Error('加载 3D 脚本失败: ' + src));
        host.appendChild(s);
      });
    });
    return Promise.all(tasks);
  }

  async function boot3DScene(initialStage) {
    if (isBooting3D || scene3d) return;
    isBooting3D = true;

    const loaderBar = $('modelLoaderBar');
    const loaderText = $('modelLoaderText');
    const loaderFill = $('modelLoaderFill');
    const stageHost = $('scene3d');

    if (!stageHost) {
      if (loaderBar) loaderBar.hidden = true;
      return;
    }

    let loaderFinished = false;
    let watchdogId = 0;

    const finishLoader = (text) => {
      if (loaderFinished) return;
      loaderFinished = true;
      if (watchdogId) {
        global.clearTimeout(watchdogId);
        watchdogId = 0;
      }
      if (loaderText && text) loaderText.textContent = text;
      if (loaderFill) loaderFill.style.width = '100%';
      if (loaderBar) {
        global.setTimeout(() => {
          loaderBar.classList.add('is-done');
        }, 420);
        global.setTimeout(() => {
          loaderBar.hidden = true;
        }, 1000);
      }
    };

    if (loaderBar) {
      loaderBar.classList.remove('is-done');
      loaderBar.hidden = false;
    }
    if (loaderFill) loaderFill.style.width = '6%';
    if (loaderText) loaderText.textContent = '正在唤醒鸡鸣寺微缩庭院…';

    watchdogId = global.setTimeout(() => {
      finishLoader('网络较慢，已启用轻量化星光宝塔');
    }, 22000);

    try {
      const needScripts = !(global.THREE && global.JimingGLBLoader && global.JimingPagodaScene);
      if (needScripts) {
        await loadScriptsOrdered(
          [
            'assets/vendor/three-r128.min.js',
            `jiming-glb-loader.js?v=${ASSET_VERSION}`,
            `jiming-scene3d.js?v=${ASSET_VERSION}`
          ],
          (done, total) => {
            if (loaderFinished) return;
            const pct = 6 + Math.round((done / total) * 16);
            if (loaderFill) loaderFill.style.width = `${pct}%`;
          }
        );
      } else if (loaderFill) {
        loaderFill.style.width = '22%';
      }

      if (!global.THREE || !global.JimingPagodaScene) {
        throw new Error('3D 引擎未能初始化');
      }

      const glbSrc = (siteData.model && siteData.model.glbSrc) || 'assets/models/jiming-temple.glb';
      scene3d = new global.JimingPagodaScene(stageHost, {
        glbSrc,
        onProgress: (ratio) => {
          if (loaderFinished) return;
          const pct = Math.max(22, Math.min(99, Math.round(22 + (ratio || 0) * 77)));
          if (loaderFill) loaderFill.style.width = `${pct}%`;
          if (loaderText) loaderText.textContent = `正在唤醒鸡鸣寺微缩庭院 · ${pct}%`;
        },
        onStatus: (status) => {
          if (status === 'ready') {
            finishLoader('鸡鸣寺微缩庭院已就位');
          } else if (status === 'fallback') {
            finishLoader('已切换至轻量化星光宝塔');
          }
        }
      });

      scene3d.setStageMode(currentStage);
      if (litMaxTier > 0) {
        scene3d.setLitUpTo(litMaxTier);
      } else if (initialStage === 'pagoda') {
        scene3d.lightTier(1);
      }
      if (currentStage === 'pagoda') {
        scene3d.focusOnTier(viewingTier || 1);
      }
      if (!autoRotateEnabled && typeof scene3d.setAutoRotate === 'function') {
        scene3d.setAutoRotate(false);
      }
      if (
        currentStage === 'finale' &&
        !launchedFinaleWishes &&
        typeof scene3d.spawnWishLantern === 'function'
      ) {
        launchedFinaleWishes = true;
        [0, 1, 2].forEach((idx) => {
          global.setTimeout(() => {
            if (scene3d && currentStage === 'finale') {
              scene3d.spawnWishLantern(getActiveWishText(idx));
            }
          }, idx * 480);
        });
      }
      if (pendingCustomGlb) {
        const queued = pendingCustomGlb;
        pendingCustomGlb = null;
        scene3d.loadModel(queued);
      }
    } catch (err) {
      console.warn('[JimingApp] Scene3D init failed:', err);
      finishLoader('已切换至轻量化视觉模式');
    }
  }

  function init() {
    audio.onStateChange = updateAudioButtons;
    updateAudioButtons({
      bgmPlaying: audio.bgmPlaying,
      bgmEnabled: audio.bgmEnabled,
      sfxEnabled: audio.sfxEnabled,
      zenActive: audio.zenActive
    });

    const params = new URLSearchParams(global.location.search);
    setupAdminVisibility(params);
    applyMetaToDOM();
    bindTopAndModalControls();
    bindBellStage();
    bindPagodaStage();
    bindWishesStage();
    bindFinaleStage();
    bindFortuneStage();
    bindShakeListener();
    bindKeyboardShortcuts();
    bindStudioBridge();

    const initialStage = params.get('stage');
    if (initialStage) {
      if (initialStage === 'pagoda') {
        litMaxTier = 1;
        viewingTier = 1;
      }
      setStage(initialStage);
    } else {
      setStage('bell');
    }

    if (params.get('edit') === '1') {
      openQuickEditModal();
    }

    // 首屏交互就绪后异步按序拉取 Three.js 与 3D 模型，完全不阻塞第一幕风铃点击
    global.setTimeout(() => {
      boot3DScene(initialStage);
    }, 0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
