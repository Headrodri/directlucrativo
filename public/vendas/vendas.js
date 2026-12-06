// Página de vendas do Direct Lucrativo: o mínimo de JavaScript possível.
(function () {
  'use strict';
  var parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Simulador: o que o seguidor comenta e o que recebe no direct
  var simP = document.getElementById('simPalavra'), simE = document.getElementById('simEntrega');
  function simular() {
    document.getElementById('simCom').textContent = (simP.value || 'QUERO').trim();
    var dm = document.querySelector('.sim-dm');
    document.getElementById('simDm').textContent = (simE.value || 'o material').trim();
    dm.style.animation = 'none'; void dm.offsetWidth; dm.style.animation = '';
  }
  if (simP && simE) { simP.addEventListener('input', simular); simE.addEventListener('input', simular); }

  // Prova social: números reais do sistema (só aparecem quando forem relevantes) e depoimentos aprovados
  var fmt = function (n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' mi' : n >= 1e3 ? Math.floor(n / 1e3) + ' mil' : String(n); };
  var esc = function (t) { var d = document.createElement('div'); d.textContent = t || ''; return d.innerHTML; };
  if (window.fetch) fetch('/api/publico/prova' + (/[?&]previa=1/.test(location.search) ? '?previa=1' : ''), { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
    var n = d.numeros || {}, box = document.getElementById('numerosReais');
    if (box && n.mensagens >= 1000) {
      box.innerHTML = [[n.contas, 'contas criadas'], [n.mensagens, 'directs enviados'], [n.contatos, 'contatos captados'], [n.dados, 'e-mails e WhatsApps']]
        .filter(function (x) { return x[0] > 0; }).map(function (x) { return '<div><b>' + fmt(x[0]) + '</b><small>' + x[1] + '</small></div>'; }).join('');
      box.hidden = false;
    }
    var dep = document.getElementById('depoimentos');
    if (dep && (d.depoimentos || []).length) {
      dep.innerHTML = d.depoimentos.map(function (x) { return '<figure class="dep"><p>“' + esc(x.texto) + '”</p>' + (x.resultado ? '<span class="res">' + esc(x.resultado) + '</span>' : '') + '<footer><b>' + esc(x.nome) + '</b> ' + esc(x.perfil) + (x.tipo ? ' · ' + esc(x.tipo) : '') + '</footer></figure>'; }).join('');
      if (d.previa) dep.insertAdjacentHTML('beforebegin', '<p class="aviso-previa">Prévia: só você vê. Os depoimentos só aparecem para os visitantes depois de aprovados.</p>');
      dep.hidden = false;
    }
  }).catch(function () {});

  // Planos: abas (um plano por vez) e mensal/anual
  var abas = document.querySelectorAll('.abas-planos button'), planos = document.querySelectorAll('[data-planos] .plano');
  var indicador = document.querySelector('.abas-planos .indicador'), ordem = ['essencial', 'pro', 'business'], atualPlano = 'pro';
  function escolherPlano(nome) {
    var ib = ordem.indexOf(nome);
    atualPlano = nome;
    abas.forEach(function (b) { var on = b.getAttribute('data-plano') === nome; b.classList.toggle('ativo', on); b.setAttribute('aria-selected', on); });
    if (indicador) indicador.style.transform = 'translateX(' + ib * 100 + '%)';
    planos.forEach(function (pl) {
      var on = pl.getAttribute('data-plano') === nome;
      pl.classList.toggle('saindo-esq', !on && ordem.indexOf(pl.getAttribute('data-plano')) < ib);
      pl.classList.toggle('ativo', on);
    });
  }
  abas.forEach(function (b) { b.addEventListener('click', function () { escolherPlano(b.getAttribute('data-plano')); }); });
  if (indicador) indicador.style.transform = 'translateX(100%)';
  // Enquanto faltar o link de algum plano anual na Cakto, o "Mensal | Anual" fica escondido
  var seletorPeriodo = document.querySelector('.periodo');
  if (seletorPeriodo && document.querySelector('a[data-anual^="#"]')) seletorPeriodo.hidden = true;
  document.querySelectorAll('[data-periodo]').forEach(function (b) {
    b.addEventListener('click', function () {
      var periodo = b.getAttribute('data-periodo');
      document.querySelectorAll('[data-periodo]').forEach(function (x) { var on = x === b; x.classList.toggle('ativo', on); x.setAttribute('aria-pressed', on); });
      document.querySelectorAll('[data-mensal]').forEach(function (el) {
        var v = el.getAttribute('data-' + periodo);
        if (el.tagName === 'A') el.setAttribute('href', v); else el.innerHTML = v;
      });
    });
  });

  // Cartões que inclinam em 3D seguindo o mouse (só no computador)
  if (!parado && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.item, .cartao, .passo').forEach(function (el) {
      el.classList.add('tilt');
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.classList.add('mexendo');
        el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
        el.style.transform = 'perspective(900px) rotateX(' + (0.5 - y) * 8 + 'deg) rotateY(' + (x - 0.5) * 10 + 'deg) translateZ(6px)';
      });
      el.addEventListener('pointerleave', function () { el.classList.remove('mexendo'); el.style.transform = ''; });
    });
    // Celular do topo acompanha o mouse
    var topo = document.querySelector('.topo'), cel = document.querySelector('.topo .cel');
    if (topo && cel) {
      topo.addEventListener('pointermove', function (e) {
        var r = topo.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        cel.style.transform = 'perspective(1100px) rotateY(' + (-16 + x * 14) + 'deg) rotateX(' + (7 - y * 10) + 'deg) rotateZ(1deg)';
      });
      topo.addEventListener('pointerleave', function () { cel.style.transform = ''; });
    }
  }
  // Como funciona: cartões que deslizam para o lado
  var car = document.querySelector('.carrossel');
  if (car) {
    var slides = car.querySelectorAll('.slide'), pontos = document.querySelectorAll('.pontos i'), setas = document.querySelectorAll('.seta-c');
    var atualC = 0;
    function marcar() {
      var x = car.scrollLeft, perto = 0, menor = Infinity;
      slides.forEach(function (sl, i) { var d = Math.abs(sl.offsetLeft - car.querySelector('.trilho-c').offsetLeft - x - parseFloat(getComputedStyle(car.querySelector('.trilho-c')).paddingLeft) + parseFloat(getComputedStyle(car.querySelector('.trilho-c')).paddingLeft)); if (d < menor) { menor = d; perto = i; } });
      if (car.scrollLeft + car.clientWidth >= car.scrollWidth - 4) perto = slides.length - 1;
      atualC = perto;
      pontos.forEach(function (p, i) { p.classList.toggle('on', i === perto); });
      setas[0].disabled = perto === 0; setas[1].disabled = perto === slides.length - 1;
    }
    var pedidoC = 0;
    car.addEventListener('scroll', function () { if (!pedidoC) pedidoC = requestAnimationFrame(function () { pedidoC = 0; marcar(); }); }, { passive: true });
    function ir(n) { n = Math.max(0, Math.min(slides.length - 1, n)); car.scrollTo({ left: slides[n].offsetLeft - slides[0].offsetLeft, behavior: parado ? 'auto' : 'smooth' }); }
    setas.forEach(function (b) { b.addEventListener('click', function () { ir(atualC + Number(b.getAttribute('data-ir'))); }); });
    car.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); ir(atualC + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); ir(atualC - 1); } });
    // Um "empurrãozinho" na primeira vez que aparece, para mostrar que dá para arrastar
    if (!parado && 'IntersectionObserver' in window) {
      var dica = new IntersectionObserver(function (itens) {
        if (!itens[0].isIntersecting) return; dica.disconnect();
        if (car.scrollLeft > 0) return;
        setTimeout(function () { car.scrollTo({ left: 70, behavior: 'smooth' }); setTimeout(function () { if (car.scrollLeft <= 80) car.scrollTo({ left: 0, behavior: 'smooth' }); }, 650); }, 500);
      }, { threshold: 0.6 });
      dica.observe(car);
    }
  }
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
