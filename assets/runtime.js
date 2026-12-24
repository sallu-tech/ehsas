/* Minimal template runtime for the Ehsas clickable prototype.
   Supports {{path}} holes, <template data-for> loops, <template data-if> branches,
   on* event attributes bound to functions, and a class with state/setState. */
(function () {
  'use strict';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, p);
    schedule();
  };
  DCLogic.prototype.forceUpdate = function () { schedule(); };
  window.DCLogic = DCLogic;

  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    var parts = expr.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function str(v) { return v == null ? '' : String(v); }
  function interp(text, scope) {
    return text.replace(HOLE, function (_, e) { return str(lookup(e, scope)); });
  }

  var EVENT_MAP = { onclick: 'click', onchange: 'change', oninput: 'input', onsubmit: 'submit',
    onkeydown: 'keydown', onkeyup: 'keyup', onfocus: 'focus', onblur: 'blur',
    onmouseenter: 'mouseenter', onmouseleave: 'mouseleave' };

  function renderChildren(parent, out, scope, inSvg) {
    var kids = parent.childNodes;
    for (var i = 0; i < kids.length; i++) renderNode(kids[i], out, scope, inSvg);
  }

  function renderNode(node, out, scope, inSvg) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(interp(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === 'template' && node.hasAttribute('data-for')) {
      var list = lookup((WHOLE.exec(node.getAttribute('data-for')) || [])[1] || '', scope) || [];
      var as = node.getAttribute('data-as') || 'item';
      for (var j = 0; j < list.length; j++) {
        var s = Object.create(scope); s[as] = list[j]; s.$index = j;
        renderChildren(node.content, out, s, inSvg);
      }
      return;
    }
    if (tag === 'template' && node.hasAttribute('data-if')) {
      var cond = lookup((WHOLE.exec(node.getAttribute('data-if')) || [])[1] || '', scope);
      if (cond) renderChildren(node.content, out, scope, inSvg);
      return;
    }
    var svg = inSvg || tag === 'svg';
    var el = svg ? document.createElementNS(SVG_NS, node.tagName) : document.createElement(tag);
    var attrs = node.attributes;
    for (var k = 0; k < attrs.length; k++) {
      var name = attrs[k].name, val = attrs[k].value;
      if (name.indexOf('hint-') === 0) continue;
      var m = WHOLE.exec(val);
      var lname = name.toLowerCase();
      if (lname.indexOf('on') === 0 && m) {
        var fn = lookup(m[1], scope);
        if (typeof fn === 'function') {
          var ev = EVENT_MAP[lname] || lname.slice(2);
          if (ev === 'change' && (tag === 'input' || tag === 'textarea')) ev = 'input';
          el.addEventListener(ev, fn);
        }
        continue;
      }
      var v = m ? lookup(m[1], scope) : interp(val, scope);
      if (m && (v === false || v == null)) continue;
      if ((lname === 'value') && (tag === 'input' || tag === 'textarea' || tag === 'select')) {
        el.__value = str(v);
        el.setAttribute('value', str(v));
        continue;
      }
      el.setAttribute(name, m && v === true ? '' : str(v));
    }
    renderChildren(node, el, scope, svg);
    if (el.__value !== undefined) el.value = el.__value;
    out.appendChild(el);
  }

  var comp = null, tpl = null, root = null, pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    (window.queueMicrotask || setTimeout)(function () { pending = false; render(); });
  }
  function fields() { return Array.prototype.slice.call(root.querySelectorAll('input,select,textarea,button')); }
  function render() {
    var active = document.activeElement, idx = -1, selS = null, selE = null;
    if (active && root.contains(active)) {
      idx = fields().indexOf(active);
      try { selS = active.selectionStart; selE = active.selectionEnd; } catch (e) { }
    }
    var frag = document.createDocumentFragment();
    renderChildren(tpl.content, frag, comp.renderVals() || {}, false);
    root.replaceChildren(frag);
    if (idx >= 0) {
      var f = fields()[idx];
      if (f) { f.focus(); try { if (selS != null) f.setSelectionRange(selS, selE); } catch (e) { } }
    }
  }
  window.mountPrototype = function (Component) {
    tpl = document.getElementById('screen-template');
    root = document.getElementById('screen-root');
    comp = new Component({});
    render();
    if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
  };
})();
