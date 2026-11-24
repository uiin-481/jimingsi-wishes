(function (global) {
  'use strict';

  const STATIC_FILES = [
    'index.html',
    'studio.html',
    'jiming.css',
    'jiming-audio.js',
    'jiming-glb-loader.js',
    'jiming-scene3d.js',
    'jiming-app.js',
    'jiming-studio.js',
    'README_部署说明.txt',
    'serve.py',
    'local_server.ps1',
    '一键双击启动(Windows).bat',
    'assets/vendor/three-r128.min.js',
    'assets/vendor/jszip.min.js',
    'assets/vendor/THREE-LICENSE.txt',
    'assets/vendor/JSZIP-LICENSE.txt',
    'assets/fonts/handwriting.ttf',
    'assets/img/pagoda-art.png',
    'assets/img/pcb-back.png',
    'assets/img/pcb-bell.png',
    'assets/img/bell-sketch.png',
    'assets/img/bell-white.png',
    'assets/img/incense.png',
    'assets/img/seal-yuan.png',
    'assets/img/title-echoes.png',
    'assets/img/title-lantern.png',
    'assets/img/sub-heguang.png',
    'assets/img/sub-wish3.png',
    'assets/img/sub-zhinian.png',
    'assets/img/sub-tapwish.png',
    'assets/img/gold-frame.png',
    'assets/img/inner-frame.png',
    'assets/img/lotus-side.png',
    'assets/img/lotus-top.png',
    'assets/img/plaque-jiming.jpg'
  ];

  const $ = (id) => document.getElementById(id);

  let siteData = global.loadJimingSiteData();
  let pendingAudioFile = null; // { name, ext, blob }
  let pendingAudioObjectUrl = '';
  let pendingGlbFile = null; // { name, blob }
  let toastTimer = null;
  let syncTimer = null;

  function showToast(msg, duration = 2400) {
    const el = $('studioToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      el.classList.remove('is-visible');
    }, duration);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function compressImageFile(file, maxEdge = 1400, quality = 0.88) {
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

  function syncPreview(saveLocal = true) {
    if (saveLocal) {
      global.saveJimingSiteData(siteData);
    }
    const frame = $('previewFrame');
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          { type: 'jiming-sync-data', data: siteData },
          '*'
        );
      } catch (_) {}
    }
  }

  function scheduleSync() {
    if (syncTimer) global.clearTimeout(syncTimer);
    syncTimer = global.setTimeout(() => syncPreview(true), 160);
  }

  // =========================================================
  // 1. 渲染编辑表单
  // =========================================================
  function renderMetaFields() {
    const m = siteData.meta || {};
    document.querySelectorAll('[data-meta]').forEach((input) => {
      const key = input.getAttribute('data-meta');
      input.value = m[key] || '';
    });
  }

  function renderPhotoFields() {
    const pf = siteData.photoFrame || {};
    if ($('studioPhotoPreview')) {
      $('studioPhotoPreview').src = pf.src || pf.fallbackSvg || 'assets/img/pagoda-art.png';
    }
    if ($('inputPhotoCaption')) $('inputPhotoCaption').value = pf.caption || '';
    if ($('inputPhotoDate')) $('inputPhotoDate').value = pf.dateLabel || '';
  }

  function renderPagodaEditor() {
    const host = $('pagodaTiersEditor');
    if (!host) return;
    host.innerHTML = '';

    (siteData.pagodaTiers || []).forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'group-card';
      const label = idx < 6 ? `第 ${idx + 1} 层心灯` : '第 7 层 · 塔顶圆满';
      card.innerHTML = `
        <div class="group-head">
          <h3>${label}</h3>
          <button type="button" class="btn btn-preview-pagoda" data-tier="${idx + 1}">在右侧预览点塔</button>
        </div>
        <div class="form-grid-2">
          <label class="fld">层名标题<input type="text" data-field="name" value="${escapeHtml(item.name)}"></label>
          <label class="fld">吉签标签<input type="text" data-field="tag" value="${escapeHtml(item.tag)}"></label>
        </div>
        <label class="fld">古风签诗<input type="text" data-field="poem" value="${escapeHtml(item.poem)}"></label>
        <label class="fld">寄语正文<textarea data-field="message">${escapeHtml(item.message)}</textarea></label>
      `;

      card.querySelectorAll('input, textarea').forEach((el) => {
        el.addEventListener('input', () => {
          const f = el.getAttribute('data-field');
          siteData.pagodaTiers[idx][f] = el.value;
          scheduleSync();
        });
      });

      card.querySelector('.btn-preview-pagoda').addEventListener('click', () => {
        syncPreview(true);
        jumpPreviewStage('pagoda');
      });

      host.appendChild(card);
    });
  }

  function renderWishesEditor() {
    const host = $('wishSlipsEditor');
    if (!host) return;
    host.innerHTML = '';

    (siteData.wishSlips || []).forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'group-card';
      card.innerHTML = `
        <div class="group-head">
          <h3>愿笺 ${idx + 1} · 正面写愿 &amp; 背面回响</h3>
          <button type="button" class="btn btn-preview-wishes">预览愿笺</button>
        </div>
        <div class="form-grid-2">
          <label class="fld">正面卡片标题<input type="text" data-field="title" value="${escapeHtml(item.title)}"></label>
          <label class="fld">写愿提示语<input type="text" data-field="prompt" value="${escapeHtml(item.prompt)}"></label>
        </div>
        <label class="fld">输入框占位示例<input type="text" data-field="placeholder" value="${escapeHtml(item.placeholder)}"></label>
        <label class="fld">灵感词条（用中文或英文逗号分隔）<input type="text" data-field="quickTags" value="${escapeHtml((item.quickTags || []).join('，'))}"></label>
        <div class="form-grid-2">
          <label class="fld">背面「回响」标题<input type="text" data-field="echoTitle" value="${escapeHtml(item.echoTitle)}"></label>
          <label class="fld">底部金句<input type="text" data-field="echoQuote" value="${escapeHtml(item.echoQuote)}"></label>
        </div>
        <label class="fld">背面「回响」寄语正文<textarea data-field="echoContent">${escapeHtml(item.echoContent)}</textarea></label>
      `;

      card.querySelectorAll('input, textarea').forEach((el) => {
        el.addEventListener('input', () => {
          const f = el.getAttribute('data-field');
          if (f === 'quickTags') {
            siteData.wishSlips[idx].quickTags = el.value
              .split(/[,，、]/)
              .map((s) => s.trim())
              .filter(Boolean);
          } else {
            siteData.wishSlips[idx][f] = el.value;
          }
          scheduleSync();
        });
      });

      card.querySelector('.btn-preview-wishes').addEventListener('click', () => {
        syncPreview(true);
        jumpPreviewStage('wishes');
      });

      host.appendChild(card);
    });
  }

  function renderFortunesEditor() {
    const host = $('fortunesEditor');
    if (!host) return;
    host.innerHTML = '';

    (siteData.dailyFortunes || []).forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'group-card';
      card.innerHTML = `
        <div class="group-head">
          <h3>${escapeHtml(item.number || `第 ${idx + 1} 签`)} · ${escapeHtml(item.title || '')}</h3>
          <button type="button" class="btn btn-danger btn-del-fortune">删除</button>
        </div>
        <div class="form-grid-2">
          <label class="fld">签号<input type="text" data-field="number" value="${escapeHtml(item.number)}"></label>
          <label class="fld">吉凶等级
            <select data-field="rank">
              <option value="上上签" ${item.rank === '上上签' ? 'selected' : ''}>上上签</option>
              <option value="大吉" ${item.rank === '大吉' ? 'selected' : ''}>大吉</option>
            </select>
          </label>
          <label class="fld">签题<input type="text" data-field="title" value="${escapeHtml(item.title)}"></label>
          <label class="fld">今日宜<input type="text" data-field="yi" value="${escapeHtml(item.yi)}"></label>
        </div>
        <label class="fld">签诗<input type="text" data-field="poem" value="${escapeHtml(item.poem)}"></label>
        <label class="fld">专属解签 / 温柔提示<textarea data-field="meaning">${escapeHtml(item.meaning)}</textarea></label>
        <label class="fld">今日避 / 小提醒<input type="text" data-field="ji" value="${escapeHtml(item.ji)}"></label>
      `;

      card.querySelectorAll('input, select, textarea').forEach((el) => {
        el.addEventListener('input', () => {
          const f = el.getAttribute('data-field');
          siteData.dailyFortunes[idx][f] = el.value;
          scheduleSync();
        });
      });

      card.querySelector('.btn-del-fortune').addEventListener('click', () => {
        if (siteData.dailyFortunes.length <= 1) {
          showToast('至少保留一支每日吉签');
          return;
        }
        siteData.dailyFortunes.splice(idx, 1);
        renderFortunesEditor();
        scheduleSync();
      });

      host.appendChild(card);
    });
  }

  function renderAudioFields() {
    const a = siteData.audio || {};
    if ($('selBgmEnabled')) $('selBgmEnabled').value = String(a.bgmEnabled !== false);
    if ($('selSfxEnabled')) $('selSfxEnabled').value = String(a.sfxEnabled !== false);
    if ($('inputBgmTitle')) $('inputBgmTitle').value = a.bgmTitle || 'Rain - Differences';
    if ($('rangeBgmVol')) $('rangeBgmVol').value = String(a.bgmVolume ?? 0.36);
    if ($('lblBgmVol')) $('lblBgmVol').textContent = `${Math.round((a.bgmVolume ?? 0.36) * 100)}%`;
    if ($('bgmFileStatus')) {
      $('bgmFileStatus').textContent = pendingAudioFile
        ? `当前已选新音频：${pendingAudioFile.name}（导出 ZIP 时将自动打包进 assets/media/）`
        : `当前音源：${a.bgmSrc || 'assets/media/bgm.ogg'}`;
    }
    if ($('glbFileStatus')) {
      const m = siteData.model || {};
      $('glbFileStatus').textContent = pendingGlbFile
        ? `当前已选新模型：${pendingGlbFile.name}（导出 ZIP 时将自动替换 assets/models/jiming-temple.glb）`
        : `当前模型：${m.glbSrc || 'assets/models/jiming-temple.glb'}`;
    }
  }

  function renderAll() {
    renderMetaFields();
    renderPhotoFields();
    renderPagodaEditor();
    renderWishesEditor();
    renderFortunesEditor();
    renderAudioFields();
  }

  function jumpPreviewStage(stage) {
    const frame = $('previewFrame');
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage({ type: 'jiming-goto-stage', stage }, '*');
    }
  }

  // =========================================================
  // 2. 一键导出 Cloudflare Pages 完整可部署 ZIP
  // =========================================================
  async function exportDeployableZip() {
    if (!global.JSZip) {
      showToast('缺少 JSZip 组件，无法导出');
      return;
    }
    if (global.location.protocol === 'file:') {
      showToast('请先双击「一键双击启动(Windows).bat」启动本地服务后再导出 ZIP', 4000);
      return;
    }

    const btn = $('btnExportZip');
    const origText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = '正在打包网站与素材…';
    }

    try {
      const zip = new global.JSZip();
      const bakedData = JSON.parse(JSON.stringify(siteData));
      bakedData.publishedAt = Date.now();

      // 若用户上传了自定义背景音乐，写入 assets/media/custom-bgm.<ext> 并更新配置路径
      if (pendingAudioFile) {
        const mediaPath = `assets/media/custom-bgm.${pendingAudioFile.ext}`;
        zip.file(mediaPath, pendingAudioFile.blob);
        bakedData.audio.bgmSrc = mediaPath;
      } else {
        const bgmResp = await fetch('assets/media/bgm.ogg');
        if (bgmResp.ok) {
          zip.file('assets/media/bgm.ogg', await bgmResp.arrayBuffer());
        }
      }

      // 写入 3D 模型 (.glb)
      if (pendingGlbFile) {
        zip.file('assets/models/jiming-temple.glb', pendingGlbFile.blob);
        bakedData.model = {
          glbSrc: 'assets/models/jiming-temple.glb',
          customName: pendingGlbFile.name
        };
      } else {
        const glbResp = await fetch('assets/models/jiming-temple.glb');
        if (glbResp.ok) {
          zip.file('assets/models/jiming-temple.glb', await glbResp.arrayBuffer());
        }
      }

      // 烘焙最新数据进 jiming-data.js
      const dataJsResp = await fetch('jiming-data.js');
      if (!dataJsResp.ok) throw new Error('无法读取 jiming-data.js');
      const dataJsSource = await dataJsResp.text();
      const startMarker = '/* __JIMING_DEFAULT_DATA_START__ */';
      const endMarker = '/* __JIMING_DEFAULT_DATA_END__ */';
      const startIdx = dataJsSource.indexOf(startMarker);
      const endIdx = dataJsSource.indexOf(endMarker);
      if (startIdx === -1 || endIdx === -1) {
        throw new Error('jiming-data.js 标记缺失');
      }
      const before = dataJsSource.slice(0, startIdx);
      const after = dataJsSource.slice(endIdx + endMarker.length);
      const bakedBlock =
        `${startMarker}\n  const DEFAULT_DATA = ${JSON.stringify(bakedData, null, 2)};\n  ${endMarker}`;
      zip.file('jiming-data.js', before + bakedBlock + after);

      // 打包全部静态文件与素材
      for (let i = 0; i < STATIC_FILES.length; i++) {
        const path = STATIC_FILES[i];
        const resp = await fetch(path);
        if (!resp.ok) {
          throw new Error(`读取文件失败: ${path}`);
        }
        const buf = await resp.arrayBuffer();
        zip.file(path, buf);
      }

      const blob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '鸡鸣寺_愿有回响_完整可部署网站.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      global.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast('已成功导出完整可部署网站 ZIP！', 3200);
    } catch (err) {
      console.error(err);
      showToast('导出失败：' + (err && err.message ? err.message : String(err)), 4000);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  // =========================================================
  // 3. 绑定所有编辑器事件
  // =========================================================
  function bindEvents() {
    if (global.location.protocol === 'file:' && $('protocolWarning')) {
      $('protocolWarning').classList.add('is-visible');
    }

    // 分区切换
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('is-active', p.id === 'tab-' + target));
      });
    });

    // 基础信息绑定
    document.querySelectorAll('[data-meta]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.getAttribute('data-meta');
        siteData.meta[key] = input.value;
        scheduleSync();
      });
    });

    // 留白框合照绑定
    if ($('inputStudioPhoto')) {
      $('inputStudioPhoto').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          siteData.photoFrame.src = await compressImageFile(file, 1400, 0.88);
          renderPhotoFields();
          syncPreview(true);
          jumpPreviewStage('finale');
          showToast('合照已更新，右侧纪念卡已同步');
        } catch (_) {
          showToast('图片解析失败');
        }
        e.target.value = '';
      });
    }

    if ($('btnStudioClearPhoto')) {
      $('btnStudioClearPhoto').addEventListener('click', () => {
        siteData.photoFrame.src = '';
        renderPhotoFields();
        syncPreview(true);
        showToast('已恢复默认鸡鸣寺手绘插画');
      });
    }

    if ($('inputPhotoCaption')) {
      $('inputPhotoCaption').addEventListener('input', (e) => {
        siteData.photoFrame.caption = e.target.value;
        scheduleSync();
      });
    }
    if ($('inputPhotoDate')) {
      $('inputPhotoDate').addEventListener('input', (e) => {
        siteData.photoFrame.dateLabel = e.target.value;
        scheduleSync();
      });
    }

    // 新增吉签
    if ($('btnAddFortune')) {
      $('btnAddFortune').addEventListener('click', () => {
        siteData.dailyFortunes.push({
          number: `第${siteData.dailyFortunes.length + 1}签`,
          rank: '上上签',
          title: '如意常安',
          poem: '春风吹古刹，铜铃报佳音。所行皆坦途，欢喜伴朝夕。',
          meaning: '这是你新增的一支专属上上签，写下一句给好朋友的鼓励或搞笑日常吧！',
          yi: '大笑一场、吃顿好的',
          ji: '怀疑自己的好运'
        });
        renderFortunesEditor();
        scheduleSync();
        showToast('已添加新吉签');
      });
    }

    // 音频控制绑定
    if ($('selBgmEnabled')) {
      $('selBgmEnabled').addEventListener('change', (e) => {
        siteData.audio.bgmEnabled = e.target.value === 'true';
        scheduleSync();
      });
    }
    if ($('selSfxEnabled')) {
      $('selSfxEnabled').addEventListener('change', (e) => {
        siteData.audio.sfxEnabled = e.target.value === 'true';
        scheduleSync();
      });
    }
    if ($('inputBgmTitle')) {
      $('inputBgmTitle').addEventListener('input', (e) => {
        siteData.audio.bgmTitle = e.target.value;
        scheduleSync();
      });
    }
    if ($('rangeBgmVol')) {
      $('rangeBgmVol').addEventListener('input', (e) => {
        const val = Number(e.target.value);
        siteData.audio.bgmVolume = val;
        if ($('lblBgmVol')) $('lblBgmVol').textContent = `${Math.round(val * 100)}%`;
        scheduleSync();
      });
    }
    if ($('inputBgmFile')) {
      $('inputBgmFile').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
        pendingAudioFile = { name: file.name, ext, blob: file };
        if (pendingAudioObjectUrl) URL.revokeObjectURL(pendingAudioObjectUrl);
        pendingAudioObjectUrl = URL.createObjectURL(file);
        siteData.audio.bgmTitle = file.name.replace(/\.[^.]+$/, '');

        // 小音频（<2.2MB）同步写入 DataURL 以便刷新后仍在 localStorage 中预览
        if (file.size < 2200000) {
          const r = new FileReader();
          r.onload = () => {
            siteData.audio.bgmSrc = r.result;
            renderAudioFields();
            syncPreview(true);
          };
          r.readAsDataURL(file);
        } else {
          siteData.audio.bgmSrc = pendingAudioObjectUrl;
          renderAudioFields();
          syncPreview(false);
        }
        showToast(`已载入背景音乐：${file.name}`);
        e.target.value = '';
      });
    }

    if ($('btnResetBgm')) {
      $('btnResetBgm').addEventListener('click', () => {
        pendingAudioFile = null;
        siteData.audio.bgmSrc = 'assets/media/bgm.ogg';
        siteData.audio.bgmTitle = 'Rain - Differences';
        renderAudioFields();
        syncPreview(true);
        showToast('已恢复默认背景音乐');
      });
    }

    if ($('inputGlbFile')) {
      $('inputGlbFile').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        pendingGlbFile = { name: file.name, blob: file };
        siteData.model = siteData.model || {};
        siteData.model.customName = file.name;
        renderAudioFields();
        try {
          const buf = await file.arrayBuffer();
          const frame = $('previewFrame');
          if (frame && frame.contentWindow) {
            frame.contentWindow.postMessage({ type: 'jiming-load-custom-glb', buffer: buf }, '*');
          }
          jumpPreviewStage('pagoda');
          showToast(`已载入新模型：${file.name}`);
        } catch (err) {
          showToast('模型预览载入失败：' + (err && err.message ? err.message : String(err)));
        }
        e.target.value = '';
      });
    }

    if ($('btnResetGlb')) {
      $('btnResetGlb').addEventListener('click', () => {
        pendingGlbFile = null;
        siteData.model = {
          glbSrc: 'assets/models/jiming-temple.glb',
          customName: '鸡鸣寺微缩庭院 (6.03MB 优化版)'
        };
        renderAudioFields();
        syncPreview(true);
        const frame = $('previewFrame');
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage(
            { type: 'jiming-load-custom-glb', url: 'assets/models/jiming-temple.glb' },
            '*'
          );
        }
        showToast('已恢复默认鸡鸣寺 3D 模型');
      });
    }

    // 预览控制
    document.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncPreview(true);
        jumpPreviewStage(btn.getAttribute('data-jump'));
      });
    });

    if ($('btnToggleDevice')) {
      $('btnToggleDevice').addEventListener('click', () => {
        const frame = $('previewFrame');
        if (!frame) return;
        const isDesktop = frame.classList.toggle('is-desktop');
        $('btnToggleDevice').textContent = isDesktop ? '切换手机竖屏预览' : '切换桌面宽屏预览';
      });
    }

    const previewFrame = $('previewFrame');
    if (previewFrame) {
      previewFrame.addEventListener('load', () => {
        syncPreview(false);
      });
    }

    // 顶部操作按钮
    if ($('btnSaveLocal')) {
      $('btnSaveLocal').addEventListener('click', () => {
        const res = global.saveJimingSiteData(siteData);
        syncPreview(false);
        showToast(res.ok ? '已保存至浏览器本地' : '保存失败：' + res.error);
      });
    }

    if ($('btnExportJson')) {
      $('btnExportJson').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(siteData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '鸡鸣寺_愿有回响_配置备份.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        global.setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast('已导出 JSON 配置文件');
      });
    }

    if ($('inputImportJson')) {
      $('inputImportJson').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = () => {
          try {
            const parsed = JSON.parse(r.result);
            if (!parsed || typeof parsed !== 'object' || !parsed.meta) {
              throw new Error('JSON 格式不符合配置文件结构');
            }
            siteData = parsed;
            global.saveJimingSiteData(siteData);
            renderAll();
            syncPreview(false);
            showToast('配置导入成功');
          } catch (err) {
            showToast('导入失败：' + err.message);
          }
        };
        r.readAsText(file);
        e.target.value = '';
      });
    }

    if ($('btnResetDefault')) {
      $('btnResetDefault').addEventListener('click', () => {
        if (!global.confirm('确定要清除本地修改，恢复成初始默认文案和插画吗？')) return;
        pendingAudioFile = null;
        siteData = global.resetJimingSiteData();
        renderAll();
        syncPreview(false);
        showToast('已恢复默认配置');
      });
    }

    if ($('btnExportZip')) {
      $('btnExportZip').addEventListener('click', exportDeployableZip);
    }
  }

  function init() {
    renderAll();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
