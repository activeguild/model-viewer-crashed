(function () {
  'use strict';

  var LOG_KEY = 'mvc-log';
  var SES_KEY = 'mvc-sessions';
  var MAX_LOG = 3000;
  var MINOR = { 'webgl-context-created': 1, 'model-progress': 1 };

  var sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var $ = function (id) { return document.getElementById(id); };

  // ---------- storage ----------
  function load(key, def) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }

  var logs = load(LOG_KEY, []);
  var sessions = load(SES_KEY, {});

  var navEntry = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
  sessions[sid] = {
    start: Date.now(),
    lastBeat: Date.now(),
    navType: navEntry.type || 'unknown',
    ua: navigator.userAgent,
    flags: {}
  };
  // 古いセッションを削除（直近 20 件のみ保持）
  Object.keys(sessions).sort(function (a, b) { return sessions[a].start - sessions[b].start; })
    .slice(0, -20).forEach(function (k) { delete sessions[k]; });
  save(SES_KEY, sessions);

  // ---------- logging ----------
  function log(type, detail) {
    var entry = {
      sid: sid,
      t: Date.now(),
      p: Math.round(performance.now()),
      type: type,
      detail: detail == null ? '' : String(detail),
      vis: document.visibilityState
    };
    logs.push(entry);
    if (logs.length > MAX_LOG) logs.splice(0, logs.length - MAX_LOG);
    var s = sessions[sid];
    s.flags[type] = (s.flags[type] || 0) + 1;
    s.lastBeat = entry.t;
    // 同期的に保存（クラッシュ直前のイベントも残るように）
    save(LOG_KEY, logs);
    save(SES_KEY, sessions);
    renderEntry(entry);
    renderSummary();
  }

  // ---------- render ----------
  function fmt(t) {
    var d = new Date(t);
    var pad = function (n, l) { return String(n).padStart(l || 2, '0'); };
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + '.' + pad(d.getMilliseconds(), 3);
  }
  function cls(type) {
    if (type === 'visibilitychange' || type === 'focus' || type === 'blur') return 'ev-vis';
    if (type === 'pagehide' || type === 'pageshow' || type === 'freeze' || type === 'resume' || type === 'beforeunload') return 'ev-page';
    if (/webglcontext|error|crash|oom/i.test(type)) return 'ev-bad';
    if (type === 'session-start' || type === 'previous-session') return 'ev-boot';
    if (/^ar-|quick-look|hashchange/.test(type)) return 'ev-ar';
    return '';
  }
  function renderEntry(e) {
    if ($('onlyKey').checked && MINOR[e.type]) return;
    var li = document.createElement('li');
    li.className = cls(e.type) + (e.sid === sid ? '' : ' prev');
    li.innerHTML = '<span class="t"></span><span class="sid"></span><span class="ty"></span><span class="vs"></span><span class="dt"></span>';
    li.children[0].textContent = fmt(e.t);
    li.children[1].textContent = e.sid === sid ? '今回' : e.sid.slice(-4);
    li.children[2].textContent = e.type;
    li.children[3].textContent = e.vis;
    li.children[4].textContent = e.detail;
    var ol = $('log');
    ol.insertBefore(li, ol.firstChild);
  }
  function renderAll() {
    $('log').innerHTML = '';
    logs.forEach(renderEntry);
  }

  function arCell(f) {
    var out = ['session-started', 'object-placed', 'not-presenting', 'failed'].filter(function (k) { return f['ar:' + k]; })
      .map(function (k) { return '<span class="st-' + k + '">' + k + '×' + f['ar:' + k] + '</span>'; });
    return out.length ? out.join('<br>') : '<span class="n">—</span>';
  }
  function renderSummary() {
    var ids = Object.keys(sessions).sort(function (a, b) { return sessions[b].start - sessions[a].start; }).slice(0, 6);
    var yes = function (n) { return n ? '<b class="y">✔ ' + n + '</b>' : '<span class="n">—</span>'; };
    var rows = ids.map(function (k) {
      var s = sessions[k], f = s.flags;
      var cur = k === sid;
      var ended = cur ? '<span class="cur">実行中</span>'
        : (f.pagehide ? '正常 (pagehide)' : '<b class="bad">異常終了の可能性</b>');
      return '<tr' + (cur ? ' class="curRow"' : '') + '>' +
        '<td>' + k.slice(-4) + '</td>' +
        '<td>' + new Date(s.start).toLocaleTimeString() + '<br><small>' + s.navType + '</small></td>' +
        '<td>' + new Date(s.lastBeat).toLocaleTimeString() + '</td>' +
        '<td>' + arCell(f) + '</td>' +
        '<td>' + yes(f['webglcontextlost']) + '</td>' +
        '<td>' + yes(f['mv-error']) + '</td>' +
        '<td>' + yes(f['visibility:hidden']) + '</td>' +
        '<td>' + yes(f['visibility:hidden->visible']) + '</td>' +
        '<td>' + yes(f['blur']) + '</td>' +
        '<td>' + yes(f['focus']) + '</td>' +
        '<td>' + yes(f['pagehide']) + '</td>' +
        '<td>' + ended + '</td></tr>';
    }).join('');
    $('summary').innerHTML =
      '<h2>セッション別サマリ</h2>' +
      '<div class="tblWrap"><table><thead><tr><th>ID</th><th>開始</th><th>最終生存</th><th>ar-status</th><th>contextlost</th><th>mv error</th><th>visible→hidden</th><th>hidden→visible</th><th>blur</th><th>focus</th><th>pagehide</th><th>終了状態</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<p class="muted">「異常終了の可能性」= pagehide が記録されずにセッションが終わった（タブのクラッシュ／強制終了の疑い）。visible→hidden が ✔ ならクラッシュ前に visibilitychange が発火、hidden→visible / focus は AR (Scene Viewer) から戻ったときなどに記録されます。</p>';
  }

  // ---------- boot ----------
  var prevIds = Object.keys(sessions).filter(function (k) { return k !== sid; })
    .sort(function (a, b) { return sessions[b].start - sessions[a].start; });
  renderAll();
  log('session-start', 'navigation=' + (navEntry.type || 'unknown') + ' / ' + navigator.userAgent);
  if (prevIds.length) {
    var p = sessions[prevIds[0]], pf = p.flags;
    log('previous-session',
      'id=' + prevIds[0].slice(-4) +
      ' pagehide=' + (pf.pagehide ? 'あり' : 'なし') +
      ' visible→hidden=' + (pf['visibility:hidden'] ? 'あり' : 'なし') +
      ' hidden→visible=' + (pf['visibility:hidden->visible'] ? 'あり' : 'なし') +
      ' focus=' + (pf.focus || 0) +
      ' ar-status=[' + ['session-started', 'object-placed', 'not-presenting', 'failed'].filter(function (k) { return pf['ar:' + k]; }).map(function (k) { return k + '×' + pf['ar:' + k]; }).join(',') + ']' +
      ' contextlost=' + (pf.webglcontextlost || 0) +
      ' 最終生存からの経過=' + Math.round((Date.now() - p.lastBeat) / 1000) + 's');
  }

  // heartbeat（最終生存時刻）
  setInterval(function () {
    sessions[sid].lastBeat = Date.now();
    save(SES_KEY, sessions);
  }, 1000);

  // ---------- page lifecycle events ----------
  var lastVis = document.visibilityState;
  var lastHiddenAt = null, lastVisibleAt = null, lastBlurAt = null;
  function bump(key) { var f = sessions[sid].flags; f[key] = (f[key] || 0) + 1; }
  document.addEventListener('visibilitychange', function () {
    var now = document.visibilityState;
    var detail = lastVis + '→' + now;
    bump('visibility:' + now);
    if (now === 'hidden') {
      lastHiddenAt = performance.now();
    } else if (now === 'visible') {
      lastVisibleAt = performance.now();
      if (lastVis === 'hidden') {
        bump('visibility:hidden->visible');
        if (lastHiddenAt != null) detail += ' (hidden だった時間 ' + Math.round(lastVisibleAt - lastHiddenAt) + 'ms)';
      }
    }
    lastVis = now;
    log('visibilitychange', detail + sinceAR());
  });
  window.addEventListener('hashchange', function () { log('hashchange', location.hash + sinceAR()); });
  window.addEventListener('pagehide', function (e) { log('pagehide', 'persisted=' + e.persisted); });
  window.addEventListener('pageshow', function (e) { log('pageshow', 'persisted=' + e.persisted); });
  window.addEventListener('beforeunload', function () { log('beforeunload', ''); });
  document.addEventListener('freeze', function () { log('freeze', ''); });
  document.addEventListener('resume', function () { log('resume', ''); });
  window.addEventListener('focus', function () {
    var t = performance.now(), parts = ['hasFocus=' + document.hasFocus()];
    if (lastBlurAt != null) parts.push('blur から ' + Math.round(t - lastBlurAt) + 'ms');
    if (lastVisibleAt != null) parts.push('visible から ' + Math.round(t - lastVisibleAt) + 'ms');
    log('focus', parts.join(' / ') + sinceAR());
  });
  window.addEventListener('blur', function () {
    lastBlurAt = performance.now();
    log('blur', 'hasFocus=' + document.hasFocus() + sinceAR());
  });
  window.addEventListener('error', function (e) { log('window-error', e.message); });
  window.addEventListener('unhandledrejection', function (e) { log('unhandledrejection', e.reason && (e.reason.message || e.reason)); });

  // hook.js からの WebGL イベント
  window.__onGlEvent = function (ev) { log(ev.type, ev.detail); updateStats(); };
  (window.__earlyEvents || []).forEach(window.__onGlEvent);
  window.__earlyEvents = [];

  // ---------- model-viewer ----------
  var viewers = [];
  function addViewer() {
    var mv = document.createElement('model-viewer');
    mv.setAttribute('src', $('src').value);
    mv.setAttribute('camera-controls', '');
    mv.setAttribute('auto-rotate', '');
    mv.setAttribute('shadow-intensity', '1');
    mv.setAttribute('alt', 'test model');
    mv.setAttribute('ar', '');
    mv.setAttribute('ar-modes', $('arModes').value);
    if ($('iosSrc').value) mv.setAttribute('ios-src', $('iosSrc').value);
    var idx = viewers.length + 1;
    mv.addEventListener('load', function () { log('mv-load', '#' + idx); updateAR(); });
    mv.addEventListener('ar-status', function (e) {
      onArStatus(idx, e.detail && e.detail.status);
    });
    mv.addEventListener('ar-tracking', function (e) {
      log('ar-tracking', '#' + idx + ' ' + (e.detail && e.detail.status));
    });
    mv.addEventListener('quick-look-button-tapped', function () { log('quick-look-button-tapped', '#' + idx); });
    mv.addEventListener('error', function (e) {
      var d = e.detail || {};
      log('mv-error', '#' + idx + ' type=' + (d.type || '') + ' ' + (d.sourceError ? (d.sourceError.message || d.sourceError.statusMessage || d.sourceError.type || String(d.sourceError)) : ''));
    });
    mv.addEventListener('progress', function (e) {
      if (e.detail && e.detail.totalProgress === 1) log('model-progress', '#' + idx + ' 100%');
    });
    $('viewers').appendChild(mv);
    viewers.push(mv);
    log('mv-added', '#' + idx);
    updateStats();
  }

  // ---------- AR ----------
  function updateAR() {
    var mv = viewers[0];
    $('canAR').textContent = mv ? String(mv.canActivateAR) : '-';
  }
  var arStatus = {};          // viewer idx -> 現在の ar-status
  var arActivatedAt = null;   // 最後に activateAR() を呼んだ時刻 (performance.now)
  var arHistory = [];
  function sinceAR() {
    return arActivatedAt == null ? '' : ' [activateAR から ' + Math.round(performance.now() - arActivatedAt) + 'ms]';
  }
  function onArStatus(idx, status) {
    var prev = arStatus[idx] || 'not-presenting';
    arStatus[idx] = status;
    sessions[sid].flags['ar:' + status] = (sessions[sid].flags['ar:' + status] || 0) + 1;
    var el = arActivatedAt == null ? null : Math.round(performance.now() - arActivatedAt);
    arHistory.unshift({ t: Date.now(), idx: idx, from: prev, to: status, el: el, vis: document.visibilityState, focus: document.hasFocus() });
    log('ar-status', '#' + idx + ' ' + prev + ' → ' + status + sinceAR());
    renderAr();
  }
  function renderAr() {
    var cur = arStatus[1] || 'not-presenting';
    var badge = $('arStatus');
    badge.textContent = cur;
    badge.className = 'badge st-' + cur;
    $('arHistory').innerHTML = arHistory.slice(0, 20).map(function (h) {
      return '<li><span class="t">' + fmt(h.t) + '</span> #' + h.idx + ' <b>' + h.from + ' → <span class="st-' + h.to + '">' + h.to + '</span></b>' +
        (h.el == null ? '' : ' <span class="muted">activateAR から ' + h.el + 'ms</span>') +
        ' <span class="muted">(' + h.vis + ', hasFocus=' + h.focus + ')</span></li>';
    }).join('') || '<li class="muted">まだ変化はありません</li>';
  }

  function activateAR() {
    var mv = viewers[0];
    if (!mv) { log('ar-error', 'model-viewer がありません'); return; }
    // ar-modes / ios-src の変更を反映
    mv.setAttribute('ar-modes', $('arModes').value);
    if ($('iosSrc').value) mv.setAttribute('ios-src', $('iosSrc').value); else mv.removeAttribute('ios-src');
    arActivatedAt = performance.now();
    log('action', 'activateAR() 呼び出し canActivateAR=' + mv.canActivateAR + ' 現在の ar-status=' + (arStatus[1] || 'not-presenting'));
    try {
      var r = mv.activateAR();
      if (r && r.then) {
        r.then(function () { log('action', 'activateAR() resolved'); })
         .catch(function (e) { log('ar-error', e && (e.message || e)); });
      }
    } catch (e) {
      log('ar-error', e.message);
    }
  }

  // ---------- crash triggers ----------
  var loseExts = [];
  function loseContexts() {
    var n = 0;
    (window.__glContexts || []).forEach(function (gl) {
      if (gl.__bomb) return;
      var ext = gl.getExtension('WEBGL_lose_context');
      if (ext && !gl.isContextLost()) { ext.loseContext(); loseExts.push(ext); n++; }
    });
    log('action', 'loseContext() 実行: ' + n + ' 個');
  }
  function restoreContexts() {
    var n = 0;
    loseExts.splice(0).forEach(function (ext) { try { ext.restoreContext(); n++; } catch (e) { log('window-error', e.message); } });
    log('action', 'restoreContext() 実行: ' + n + ' 個');
  }

  var jsHold = [], jsMB = 0;
  function jsBomb() {
    try {
      var a = new Uint8Array(256 * 1024 * 1024);
      for (var i = 0; i < a.length; i += 4096) a[i] = 1; // ページを実際に確保
      jsHold.push(a); jsMB += 256;
      log('action', 'JS ヒープ確保 合計 ' + jsMB + 'MB');
    } catch (e) {
      log('oom-js', e.message); stopLoop();
    }
    updateStats();
  }

  var bombGl = null, texHold = [], gpuMB = 0, texData = null;
  function gpuBomb() {
    try {
      if (!bombGl) {
        var c = document.createElement('canvas');
        c.width = c.height = 16;
        bombGl = c.getContext('webgl2') || c.getContext('webgl');
        if (!bombGl) { log('oom-gpu', 'WebGL 取得不可'); return; }
        bombGl.__bomb = true;
        c.addEventListener('webglcontextlost', function () { log('webglcontextlost', '(GPU 圧迫用コンテキスト)'); });
      }
      var gl = bombGl;
      if (gl.isContextLost()) { log('oom-gpu', '圧迫用コンテキストはロスト済み'); stopLoop(); return; }
      var size = 4096;
      if (!texData) { texData = new Uint8Array(size * size * 4); for (var i = 0; i < texData.length; i += 97) texData[i] = i & 255; }
      for (var k = 0; k < 8; k++) {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, texData);
        texHold.push(tex); gpuMB += 64;
      }
      gl.finish();
      var err = gl.getError();
      log('action', 'GPU テクスチャ確保 合計 ' + gpuMB + 'MB' + (err ? ' glError=' + err : ''));
      if (err === gl.OUT_OF_MEMORY) { log('oom-gpu', 'GL_OUT_OF_MEMORY'); stopLoop(); }
    } catch (e) {
      log('oom-gpu', e.message); stopLoop();
    }
    updateStats();
  }

  var loopTimer = null;
  function startLoop(fn, label) {
    stopLoop();
    log('action', label + ' 連続実行開始');
    loopTimer = setInterval(fn, 300);
  }
  function stopLoop() {
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; log('action', '連続実行停止'); }
  }

  function updateStats() {
    $('mvCount').textContent = viewers.length;
    $('ctxCount').textContent = (window.__glContexts || []).length;
    $('memJs').textContent = jsMB;
    $('memGpu').textContent = gpuMB;
  }

  // ---------- UI ----------
  document.body.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    switch (b.dataset.act) {
      case 'add1': addViewer(); break;
      case 'activateAR': activateAR(); break;
      case 'activateARBomb': activateAR(); startLoop(gpuBomb, 'AR 起動後 GPU 圧迫'); break;
      case 'add10': for (var i = 0; i < 10; i++) addViewer(); break;
      case 'loseCtx': loseContexts(); break;
      case 'restoreCtx': restoreContexts(); break;
      case 'gpuBomb': gpuBomb(); break;
      case 'gpuBombLoop': startLoop(gpuBomb, 'GPU 圧迫'); break;
      case 'jsBomb': jsBomb(); break;
      case 'jsBombLoop': startLoop(jsBomb, 'JS ヒープ圧迫'); break;
      case 'stop': stopLoop(); break;
      case 'copy':
        var text = logs.map(function (l) {
          return new Date(l.t).toISOString() + '\t' + l.sid + '\t' + l.type + '\t' + l.vis + '\t' + l.detail;
        }).join('\n');
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
          .then(function () { b.textContent = 'コピーしました'; setTimeout(function () { b.textContent = 'コピー'; }, 1500); })
          .catch(function () { prompt('コピーしてください', text); });
        break;
      case 'clear':
        if (!confirm('ログとセッション記録を消去しますか？')) return;
        logs = []; Object.keys(sessions).forEach(function (k) { if (k !== sid) delete sessions[k]; });
        sessions[sid].flags = {};
        save(LOG_KEY, logs); save(SES_KEY, sessions);
        renderAll(); renderSummary();
        break;
    }
  });
  $('onlyKey').addEventListener('change', renderAll);

  renderAr();
  customElements.whenDefined('model-viewer').then(function () {
    log('mv-defined', 'model-viewer 読み込み完了');
    addViewer();
  });
})();
