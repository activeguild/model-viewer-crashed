// model-viewer の読み込み前に実行し、生成される WebGL コンテキストを捕捉する。
(function () {
  window.__glContexts = [];
  window.__earlyEvents = [];
  function wrap(proto) {
    if (!proto || !proto.getContext) return;
    var orig = proto.getContext;
    proto.getContext = function (type) {
      var ctx = orig.apply(this, arguments);
      if (ctx && /webgl/i.test(String(type)) && window.__glContexts.indexOf(ctx) === -1) {
        window.__glContexts.push(ctx);
        var canvas = this;
        if (canvas.addEventListener) {
          canvas.addEventListener('webglcontextlost', function (e) {
            (window.__onGlEvent || function (ev) { window.__earlyEvents.push(ev); })({ type: 'webglcontextlost', detail: e.statusMessage || '' });
          });
          canvas.addEventListener('webglcontextrestored', function () {
            (window.__onGlEvent || function (ev) { window.__earlyEvents.push(ev); })({ type: 'webglcontextrestored', detail: '' });
          });
        }
        (window.__onGlEvent || function (ev) { window.__earlyEvents.push(ev); })({ type: 'webgl-context-created', detail: String(type) });
      }
      return ctx;
    };
  }
  wrap(window.HTMLCanvasElement && HTMLCanvasElement.prototype);
  wrap(window.OffscreenCanvas && OffscreenCanvas.prototype);
})();
