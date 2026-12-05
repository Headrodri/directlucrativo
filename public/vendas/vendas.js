// Página de vendas do Direct Lucrativo: o mínimo de JavaScript possível.
(function () {
  'use strict';
  var parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window)) return;

  // Animações em loop (celular do topo): só rodam enquanto estão visíveis
  var loops = new IntersectionObserver(function (itens) {
    itens.forEach(function (i) { i.target.classList.toggle('visivel', i.isIntersecting); });
  }, { threshold: 0.25 });
  document.querySelectorAll('[data-anima]').forEach(function (el) { loops.observe(el); });

  // Elementos que aparecem uma vez ao entrar na tela
  var revelar = new IntersectionObserver(function (itens) {
    itens.forEach(function (i) {
      if (i.isIntersecting) { i.target.classList.add('revelado'); revelar.unobserve(i.target); }
    });
  }, { threshold: 0.3 });
  document.querySelectorAll('[data-revelar]').forEach(function (el) { revelar.observe(el); });

  // Bloco do celular
  var palco = document.querySelector('[data-palco]');
  if (!palco) return;
  var etapas = palco.querySelectorAll('.etapa');
  if (parado) { etapas.forEach(function (e) { e.classList.add('ativa'); }); return; } // tudo parado e empilhado
  var barras = palco.querySelectorAll('.progresso i');
  var computador = window.matchMedia('(min-width: 900px)');
  var atual = -1;

  function mostrar(n) {
    if (n === atual) return;
    atual = n;
    etapas.forEach(function (e, i) { e.classList.toggle('ativa', i === n); });
    barras.forEach(function (b, i) { b.classList.toggle('feito', i <= n); });
  }

  // Computador: a seção fica presa e a etapa muda conforme a rolagem
  var pedido = 0;
  function aoRolar() {
    if (pedido) return;
    pedido = requestAnimationFrame(function () {
      pedido = 0;
      var r = palco.getBoundingClientRect();
      var total = r.height - window.innerHeight;
      var progresso = Math.min(Math.max(-r.top / (total || 1), 0), 0.999);
      mostrar(Math.floor(progresso * etapas.length));
    });
  }
  var ouvindo = false;
  var noPalco = new IntersectionObserver(function (itens) {
    var dentro = itens[0].isIntersecting && computador.matches;
    if (dentro && !ouvindo) { window.addEventListener('scroll', aoRolar, { passive: true }); ouvindo = true; aoRolar(); }
    if (!dentro && ouvindo) { window.removeEventListener('scroll', aoRolar); ouvindo = false; }
  });
  noPalco.observe(palco);

  // Celular: cada etapa anima quando aparece na tela
  var noCelular = new IntersectionObserver(function (itens) {
    if (computador.matches) return;
    itens.forEach(function (i) { i.target.classList.toggle('ativa', i.isIntersecting); });
  }, { threshold: 0.35 });
  etapas.forEach(function (e) { noCelular.observe(e); });

  computador.addEventListener('change', function () {
    atual = -1;
    if (computador.matches) mostrar(0);
    else etapas.forEach(function (e) { e.classList.remove('ativa'); });
  });
  if (!computador.matches) etapas[0].classList.remove('ativa');
})();
