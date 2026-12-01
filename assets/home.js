/* Dekorar — interações da landing page.
   Animações com Motion (motion.dev), a mesma base dos componentes Motion Primitives,
   portados para HTML/CSS/JS puros. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const doc = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const M = window.Motion;
  const canMove = !!(M && !reduce);
  if (!canMove) doc.classList.remove('motion');
  const EASE = [0.16, 1, 0.3, 1];
  const WA = 'https://wa.me/5535984336650';
  const PRODUCTS = Array.isArray(window.PRODUCTS) ? window.PRODUCTS : [];
  const byId = new Map(PRODUCTS.map(p => [p.id, p]));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Header e progresso de leitura ---------- */
  const header = $('[data-header]');
  const bar = $('[data-progress]');
  let ticking = false;
  const onScroll = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 8);
    const max = doc.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- Menu ---------- */
  const toggle = $('.menu-toggle');
  const menu = $('#menu');
  const setMenu = open => {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.firstElementChild.textContent = open ? 'Fechar' : 'Menu';
    menu.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    if (open) menu.querySelector('a')?.focus({ preventScroll: true });
  };
  toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu?.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && toggle?.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); } });
  window.matchMedia('(min-width: 1181px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

  /* ---------- Seção atual ---------- */
  const navLinks = $$('[data-nav]');
  if ('IntersectionObserver' in window && navLinks.length) {
    const map = new Map(navLinks.map(a => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      navLinks.forEach(a => a.removeAttribute('aria-current'));
      map.get(en.target.id)?.setAttribute('aria-current', 'true');
    }), { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((_, id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
  }

  /* ---------- Motion Primitives: Text Effect (título da capa) ---------- */
  const title = $('[data-text-effect]');
  if (title) {
    // cada <br> do HTML vira uma linha; as palavras de cada linha entram uma a uma
    const lines = title.innerHTML.split(/<br\s*\/?>/i).map(h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim().split(/\s+/).filter(Boolean); });
    const words = lines.flat();
    title.setAttribute('aria-label', words.join(' '));
    title.innerHTML = lines.map(ws => ws.map(w => `<span class="w" aria-hidden="true">${esc(w)}</span>`).join(' ')).join('<br>');
    if (canMove) {
      M.animate($$('.w', title), { opacity: [0, 1], filter: ['blur(10px)', 'blur(0px)'], transform: ['translateY(18px)', 'translateY(0px)'] },
        { duration: 0.8, ease: EASE, delay: M.stagger(0.07, { startDelay: 0.2 }) });
    }
  }

  /* ---------- Motion Primitives: In View (entradas das seções) ---------- */
  if (canMove) {
    $$('[data-reveal]').forEach(el => {
      M.inView(el, () => { M.animate(el, { opacity: [0, 1], transform: ['translateY(24px)', 'translateY(0px)'] }, { duration: 0.8, ease: EASE }); }, { margin: '0px 0px -8% 0px' });
    });
    $$('[data-stagger]').forEach(group => {
      M.inView(group, () => { M.animate([...group.children], { opacity: [0, 1], transform: ['translateY(18px)', 'translateY(0px)'] }, { duration: 0.7, ease: EASE, delay: M.stagger(0.08) }); }, { margin: '0px 0px -8% 0px' });
    });
  }

  /* ---------- Rolagem: títulos se formam palavra a palavra, textos e imagens aparecem ---------- */
  if (canMove) {
    const SKIP = '[data-reveal],[data-stagger],[data-fade],[data-text-effect],.cover,.slider,.servico-stage,.ad-rail,[data-blade],[data-pick-card],.toast';
    const free = el => !el.closest(SKIP);
    const BASE = '[data-text-effect],.cover,.slider,.servico-stage,.ad-rail,[data-blade],[data-pick-card],.toast';
    const freeH = el => !el.closest(BASE);
    const freeImg = el => !el.closest(BASE + ',[data-stagger]');
    const view = { margin: '0px 0px -10% 0px' };
    // títulos: cada palavra vira um span, preservando <em>, <br>, <strong>
    $$('main h1, main h2, main h3').filter(h => freeH(h) && !h.querySelector('[data-count-to]')).forEach(h => {
      const walk = node => [...node.childNodes].forEach(n => {
        if (n.nodeType === 3 && n.textContent.trim()) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.append(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
      walk(h);
      h.classList.add('rv-words');
      M.inView(h, () => {
        M.animate($$('.w', h), { opacity: [0, 1], filter: ['blur(8px)', 'blur(0px)'], transform: ['translateY(0.45em)', 'translateY(0em)'] },
          { duration: 0.7, ease: EASE, delay: M.stagger(0.055) });
      }, view);
    });
    // textos, listas e botões: sobem e desfocam para o nítido
    $$('main p, main dl, main .actions, main .tabs, main .route-map, main .numeros-line').filter(free).forEach(el => {
      if (el.closest('.rv-words') || el.parentElement?.closest('.rv')) return;
      el.classList.add('rv');
      M.inView(el, () => {
        M.animate(el, { opacity: [0, 1], filter: ['blur(6px)', 'blur(0px)'], transform: ['translateY(18px)', 'translateY(0px)'] }, { duration: 0.8, ease: EASE, delay: 0.12 })
          .then(() => { el.style.filter = ''; el.style.transform = ''; });
      }, view);
    });
    // imagens: fotos abrem como uma cortina; recortes (com sombra) sobem e entram em foco
    $$('main img').filter(freeImg).forEach(img => {
      if (img.closest('.rv')) return;
      img.classList.add('rv');
      const f = getComputedStyle(img).filter;
      const cut = f !== 'none';
      M.inView(img, () => {
        const a = cut
          ? M.animate(img, { opacity: [0, 1], filter: [`blur(10px) ${f}`, `blur(0px) ${f}`], transform: ['translateY(30px) scale(.96)', 'translateY(0px) scale(1)'] }, { duration: 0.9, ease: EASE })
          : M.animate(img, { opacity: [0, 1], clipPath: ['inset(100% 0% 0% 0%)', 'inset(0% 0% 0% 0%)'], transform: ['scale(1.08)', 'scale(1)'] }, { duration: 1.1, ease: EASE });
        a.then(() => { img.style.clipPath = ''; img.style.filter = ''; img.style.transform = ''; });
      }, view);
    });
  }

  /* ---------- Vídeos curtos (antes e depois): tocam só quando aparecem na tela ---------- */
  $$('video[data-autoplay]').forEach(v => {
    const bg = v.hasAttribute('data-bg'); // vídeo de fundo: nunca mostra controles, só o poster
    if (reduce || !('IntersectionObserver' in window)) { if (!bg) { v.controls = true; v.preload = 'metadata'; } return; }
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.play().catch(() => { if (!bg) v.controls = true; }); } else v.pause();
    }, { threshold: bg ? 0.05 : 0.35 }).observe(v);
  });

  /* ---------- Fancy Components: Text Highlighter ---------- */
  $$('[data-highlight]').forEach(el => {
    if (!canMove) { el.classList.add('is-on'); return; }
    M.inView(el, () => { setTimeout(() => el.classList.add('is-on'), 300); }, { amount: 1 });
  });

  /* ---------- Motion Primitives: Infinite Slider (marcas) ---------- */
  $$('[data-slider]').forEach(slider => {
    if (reduce) return;
    const track = $('.slider-track', slider);
    [...track.children].forEach(li => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.append(c); });
    slider.style.setProperty('--marquee-dur', `${Math.max(24, track.scrollWidth / 60)}s`);
    slider.classList.add('is-running');
  });

  /* ---------- Abas com fundo deslizante ---------- */
  const moveBg = (group, btn) => {
    const bg = $('.tabs-bg', group);
    if (!bg || !btn) return;
    bg.style.setProperty('--tx', `${btn.offsetLeft}px`);
    bg.style.setProperty('--ty', `${btn.offsetTop}px`);
    bg.style.setProperty('--tw', `${btn.offsetWidth}px`);
    bg.style.setProperty('--th', `${btn.offsetHeight}px`);
  };
  $$('[data-tabs]').forEach(list => {
    const tabs = $$('[role="tab"]', list);
    const select = (tab, focus) => {
      tabs.forEach(t => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      moveBg(list, tab);
      if (focus) tab.focus();
      if (!list.hasAttribute('data-servicos')) tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      list.dispatchEvent(new CustomEvent('tabchange', { detail: document.getElementById(tab.getAttribute('aria-controls')) }));
    };
    list.selectTab = select;
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (k) { e.preventDefault(); select(tabs[(i + k + tabs.length) % tabs.length], true); }
        if (e.key === 'Home') { e.preventDefault(); select(tabs[0], true); }
        if (e.key === 'End') { e.preventDefault(); select(tabs.at(-1), true); }
      });
    });
    requestAnimationFrame(() => moveBg(list, tabs.find(t => t.getAttribute('aria-selected') === 'true')));
  });
  window.addEventListener('resize', () => {
    $$('[data-tabs], [data-filter]').forEach(g => moveBg(g, $('[aria-selected="true"], [aria-pressed="true"]', g)));
  });

  /* ---------- Especialidades: abas ligadas aos links #obras, #residencial e #industrial ---------- */
  const servicos = $('[data-servicos]');
  if (servicos?.selectTab) {
    const sTabs = $$('[role="tab"]', servicos);
    const tabFor = id => sTabs.find(t => t.getAttribute('aria-controls') === id);
    let ready = false;
    servicos.addEventListener('tabchange', e => {
      if (!ready || !canMove || !e.detail) return;
      M.animate($$('.stage-can, .stage-stat, .stage-seal, .stage-clip, .stage-weg, .stage-surfaces li', e.detail),
        { opacity: [0, 1], transform: ['translateY(28px)', 'translateY(0px)'] }, { duration: 0.6, ease: EASE, delay: M.stagger(0.06) });
    });
    const open = (id, scroll) => {
      const t = tabFor(id);
      if (!t) return false;
      servicos.selectTab(t);
      if (scroll) document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      return true;
    };
    if (!open(location.hash.slice(1), true)) servicos.selectTab(sTabs.find(t => t.getAttribute('aria-selected') === 'true') || sTabs[0]);
    ready = true;
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]');
      const id = a?.getAttribute('href').slice(1);
      if (!id || !tabFor(id)) return;
      e.preventDefault();
      open(id, true);
      history.replaceState(null, '', `#${id}`);
    });
    window.addEventListener('hashchange', () => open(location.hash.slice(1), true));
  }

  /* ---------- Aviso curto ---------- */
  const toast = $('[data-toast]');
  let toastTimer;
  const showToast = msg => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 3200);
  };

  /* ---------- Produtos: tudo leva para a loja online (produtos.html) ---------- */
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const priceText = p => Number.isFinite(p.price) ? money.format(p.price) : 'Sob consulta';
  const shopUrl = id => `produtos.html?produto=${encodeURIComponent(id)}`;
  $$('[data-linha]').forEach(panel => {
    const items = panel.dataset.linha.split(' ').map(id => byId.get(id)).filter(Boolean);
    panel.innerHTML = `<ul class="prod-rows">${items.map(p => `
      <li class="prod-row"><div><strong>${esc(p.name.replace(' Dkorar', ''))}</strong><p>${esc(p.description)}</p></div>
      <div class="row-side"><span class="row-price">${priceText(p)}</span><a class="add" href="${shopUrl(p.id)}">Ver produto</a></div></li>`).join('')}</ul>`;
  });
  const cardHTML = p => `<li class="card">
      <a class="card-media is-pack" href="${shopUrl(p.id)}" tabindex="-1" aria-hidden="true"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async"></a>
      <p class="card-brand" translate="no">${esc(p.brand)}</p>
      <h3>${esc(p.name)}</h3>
      <p>${esc(p.description)}</p>
      <div class="card-actions"><span class="card-price">${priceText(p)}</span><a class="add" href="${shopUrl(p.id)}" aria-label="Ver ${esc(p.name)}">Ver produto</a></div>
    </li>`;
  $$('[data-step]').forEach(panel => {
    const items = panel.dataset.step.split(' ').map(id => byId.get(id)).filter(Boolean);
    panel.insertAdjacentHTML('beforeend', `<ul class="step-cards">${items.map(cardHTML).join('')}</ul>`);
  });
  $$('[data-featured]').forEach(list => {
    const items = list.dataset.featured.split(' ').map(id => byId.get(id)).filter(Boolean);
    list.innerHTML = items.map(p => `<li><a class="feat" href="${shopUrl(p.id)}">
      <span class="feat-media"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async"></span>
      <span class="feat-brand" translate="no">${esc(p.brand)}</span>
      <h3>${esc(p.name)}</h3>
      <span class="feat-price">${priceText(p)}</span></a></li>`).join('');
  });

  /* ---------- Pedras naturais: foto muda conforme a cor selecionada ---------- */
  const stonePreview = $('[data-stone-preview]');
  if (stonePreview) {
    const image = $('[data-stone-image]', stonePreview), name = $('[data-stone-name]', stonePreview), note = $('[data-stone-note]', stonePreview);
    $('.dk-pedras-cores')?.addEventListener('click', e => {
      const button = e.target.closest('[data-stone]'); if (!button) return;
      $$('[data-stone]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      name.textContent = button.dataset.stone;
      if (button.dataset.image) {
        image.src = button.dataset.image; image.alt = `Aplicação da cor ${button.dataset.stone} da linha Pedras Naturais Dkorar`;
        image.hidden = false; stonePreview.classList.remove('is-empty'); note.textContent = 'Foto de aplicação';
      } else {
        image.hidden = true; stonePreview.classList.add('is-empty'); note.textContent = 'Imagem em breve';
      }
    });
  }

  /* ---------- Ficha de orçamento (WhatsApp) ---------- */
  const form = $('[data-builder]');
  const storePhoto = $('[data-store-photo]');
  const storeSource = $('[data-store-source]');
  const storePhotos = {
    Lavras: {
      webp: 'assets/img/fachada-entrega',
      avif: 'assets/img/fachada-entrega',
      alt: 'Fachada da loja Dekorar de Lavras, branca com moldura laranja, número 91'
    },
    'Três Corações': {
      webp: 'assets/img/fachada-tres-coracoes',
      avif: 'assets/img/fachada-tres-coracoes',
      alt: 'Fachada da loja Dekorar de Três Corações, azul com letreiro amarelo da Dekorar e da Coral'
    }
  };
  function updateStorePhoto() {
    if (!form || !storePhoto) return;
    const loja = $('input[name="loja"]:checked', form)?.value || 'Lavras';
    const photo = storePhotos[loja] || storePhotos.Lavras;
    storePhoto.classList.add('is-changing');
    if (storeSource) storeSource.srcset = `${photo.avif}-sm.avif 640w, ${photo.avif}-md.avif 1080w, ${photo.avif}-lg.avif 1800w`;
    storePhoto.src = `${photo.webp}-md.webp`;
    storePhoto.srcset = `${photo.webp}-sm.webp 640w, ${photo.webp}-md.webp 1080w, ${photo.webp}-lg.webp 1800w`;
    storePhoto.alt = photo.alt;
    requestAnimationFrame(() => storePhoto.classList.remove('is-changing'));
  }
  function message() {
    const loja = $('input[name="loja"]:checked', form)?.value || 'Lavras';
    const receber = $('input[name="receber"]:checked', form)?.value;
    const detalhes = $('textarea[name="detalhes"]', form)?.value.trim();
    const lines = ['Olá, vim pelo site da Dekorar e quero um orçamento.', `Loja: ${loja}.`];
    lines.push(receber === 'retirada' ? `Vou retirar na loja de ${loja}.` : 'Preciso de entrega na obra.');
    if (detalhes) lines.push(`Detalhes: ${detalhes}`);
    return lines.join('\n');
  }
  function compose() {
    if (!form) return;
    const t = message();
    $('[data-preview]', form).textContent = t;
    $('[data-text]', form).value = t;
  }
  form?.addEventListener('input', compose);
  form?.addEventListener('change', () => { compose(); updateStorePhoto(); });
  form?.addEventListener('submit', e => {
    e.preventDefault();
    // registra o interesse como lead (não bloqueia a abertura do WhatsApp)
    const loja = $('input[name="loja"]:checked', form)?.value || 'Lavras';
    window.DekorarDB?.createLead({ message: message(), source: `orcamento-${loja}` }).catch(() => {});
    const url = `${WA}?text=${encodeURIComponent(message())}`;
    const w = window.open(url, '_blank', 'noopener');
    if (!w) window.location.href = url;
  });
  compose();
  updateStorePhoto();

  /* ---------- Watermelon UI: Copy Confirm ---------- */
  const copyText = async text => {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok;
    }
  };
  const confirmCopy = (btn, ok) => {
    const label = $('.copy-label', btn); const old = label.dataset.old || label.textContent;
    label.dataset.old = old;
    label.textContent = ok ? 'Copiado' : 'Não deu para copiar';
    btn.classList.remove('is-copied'); void btn.offsetWidth; btn.classList.add('is-copied');
    clearTimeout(btn._t); btn._t = setTimeout(() => { label.textContent = old; }, 1800);
  };
  $$('[data-copy]').forEach(btn => btn.addEventListener('click', async () => confirmCopy(btn, await copyText(btn.dataset.copy))));

  /* ---------- Leitor de cor (Canvas UI: Magnify + Motion Primitives: Text Scramble) ---------- */
  const reader = $('[data-reader]');
  if (reader) {
    const canvas = $('[data-reader-canvas]', reader);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const loupe = $('[data-loupe]', reader);
    const lctx = $('canvas', loupe).getContext('2d');
    const swatch = $('[data-swatch]', reader);
    const hexEl = $('[data-hex]', reader);
    const rgbEl = $('[data-rgb]', reader);
    const nearEl = $('[data-near]', reader);
    const nameEl = $('[data-name]', reader);
    const pick = $('[data-pick]', reader);
    const pickSw = $('[data-pick-swatch]', reader), pickName = $('[data-pick-name]', reader), pickHex = $('[data-pick-hex]', reader);
    const waBtn = $('[data-reader-wa]', reader);
    const copyHex = $('[data-copy-hex]', reader);
    // Tons de referência ilustrativos (não são códigos de fabricante)
    const TONES = [
      ['Branco', '#f6f5f1'], ['Gelo', '#e9ebe8'], ['Pérola', '#ece6da'], ['Palha', '#e6d9b8'], ['Areia', '#d8c6a4'], ['Camurça', '#c4a57f'],
      ['Bege parede', '#d9c4a5'], ['Concreto', '#b9b7b1'], ['Cinza médio', '#8f8d88'], ['Grafite', '#4a4a48'], ['Preto', '#1f1f1f'],
      ['Laranja', '#e8561f'], ['Terracota', '#b5543a'], ['Telha', '#9c4a32'], ['Amarelo', '#f2c14e'], ['Mostarda', '#c99a2e'],
      ['Verde oliva', '#7a7d4a'], ['Verde folha', '#4f7a43'], ['Verde água', '#9fd3c7'], ['Azul céu', '#9cc3e4'], ['Azul royal', '#2f4f9a'],
      ['Azul marinho', '#203255'], ['Vermelho', '#b32025'], ['Vinho', '#6e2232'], ['Rosa claro', '#ecc6c9'], ['Lilás', '#b7a6cf'],
      ['Marrom', '#6b4a33'], ['Madeira', '#9a6b43'], ['Creme', '#f0e3c4'], ['Salmão', '#f0a383']
    ];
    const toLab = hex => {
      const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
      [r, g, b] = [r, g, b].map(c => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92));
      let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
      [x, y, z] = [x, y, z].map(c => (c > 0.008856 ? Math.cbrt(c) : 7.787 * c + 16 / 116));
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    // as cores de referência são as mesmas do tintométrico (leques Coral, Suvinil e Dkorar)
    const tonesDoLeque = () => {
      const L = window.LEQUE;
      if (!L || typeof L !== 'object') return null;
      const vistos = new Set(), lista = [];
      Object.entries(L).forEach(([marca, familias]) => (familias || []).forEach(f => f.blades.forEach(lamina => lamina.forEach(([nome, codigo, hex]) => {
        const h = `#${hex}`;
        if (vistos.has(h)) return;
        vistos.add(h);
        lista.push([nome, h, marca, codigo]);
      }))));
      return lista.length ? lista : null;
    };
    const TONES_SRC = tonesDoLeque() || TONES.map(([n, h]) => [n, h, '', '']);
    const TONES_LAB = TONES_SRC.map(([n, h, marca, codigo]) => [n, h, toLab(h), marca, codigo]);
    // hexadecimal da cor (taste-skill-ignore: não é numeração de seção)
    const hexOf = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    const fmt1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    let img = null, point = { x: 0, y: 0 }, current = '#000000', scrambleTimer = null;

    const scramble = (el, finalText) => {
      if (!canMove) { el.textContent = finalText; return; }
      const chars = '0123456789ABCDEF'; let frame = 0; clearInterval(scrambleTimer);
      scrambleTimer = setInterval(() => {
        frame++;
        el.textContent = finalText.split('').map((c, i) => (i === 0 || i < frame - 1 ? c : chars[Math.floor(Math.random() * 16)])).join('');
        if (frame > finalText.length + 1) { clearInterval(scrambleTimer); el.textContent = finalText; }
      }, 32);
    };
    const mark = $('[data-mark]', reader);
    const markedSw = $('[data-marked-swatch]', reader), markedName = $('[data-marked-name]', reader), markedHex = $('[data-marked-hex]', reader);
    // o marcador fica sobre o canvas; a faixa "Cor marcada" vem logo abaixo dele
    const placeMark = () => {
      const k = canvas.clientWidth / canvas.width;
      mark.style.left = `${canvas.offsetLeft + point.x * k}px`; mark.style.top = `${canvas.offsetTop + point.y * k}px`;
    };
    addEventListener('resize', placeMark);
    // lê a cor do ponto (média 5x5) sem mexer no resultado marcado
    const sample = (x, y) => {
      x = Math.max(2, Math.min(canvas.width - 3, Math.round(x))); y = Math.max(2, Math.min(canvas.height - 3, Math.round(y)));
      const d = ctx.getImageData(x - 2, y - 2, 5, 5).data; let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      r = Math.round(r / 25); g = Math.round(g / 25); b = Math.round(b / 25);
      const hex = hexOf(r, g, b).toUpperCase();
      const lab = toLab(hex);
      const near = TONES_LAB.map(([n, h, l, marca, codigo]) => [n, h, Math.hypot(l[0] - lab[0], l[1] - lab[1], l[2] - lab[2]), marca, codigo]).sort((a, b) => a[2] - b[2]).slice(0, 4);
      return { x, y, r, g, b, hex, near };
    };
    // passar o mouse: só a etiqueta flutuante acompanha
    const preview = (x, y) => {
      if (!img) return;
      const s = sample(x, y);
      pickSw.style.backgroundColor = s.hex; pickName.textContent = s.near[0][0]; pickHex.textContent = s.hex;
    };
    // clicar: marca o ponto na foto e mostra a cor embaixo e no painel
    const read = (x, y, animate) => {
      if (!img) return;
      const { r, g, b, hex, near } = sample(x, y);
      point = { x: Math.max(2, Math.min(canvas.width - 3, Math.round(x))), y: Math.max(2, Math.min(canvas.height - 3, Math.round(y))) };
      current = hex;
      swatch.style.backgroundColor = hex;
      if (animate) scramble(hexEl, hex); else { clearInterval(scrambleTimer); hexEl.textContent = hex; }
      rgbEl.textContent = `RGB ${r}, ${g}, ${b}`;
      nameEl.textContent = near[0][0];
      pickSw.style.backgroundColor = hex; pickName.textContent = near[0][0]; pickHex.textContent = hex;
      mark.style.backgroundColor = hex; placeMark(); mark.classList.add('is-on');
      markedSw.style.backgroundColor = hex; markedName.textContent = near[0][0]; markedHex.textContent = hex;
      nearEl.innerHTML = near.map(([n, h, de, marca, codigo]) => {
        const ref = [marca, codigo].filter(Boolean).join(' · ');
        const link = marca ? `tintometrico.html?marca=${encodeURIComponent(marca)}&cor=${encodeURIComponent(n)}` : '';
        const miolo = `<i style="background:${h}"></i><span>${n}</span><small>${ref ? `${ref} · ` : ''}ΔE ${fmt1.format(de)}</small>`;
        return `<li><button type="button" data-tone="${h}" aria-label="Copiar ${n}, ${h.toUpperCase()}">${miolo}</button>${link ? `<a class="near-go" href="${link}">Preparar no tintométrico</a>` : ''}</li>`;
      }).join('');
      waBtn.href = `${WA}?text=${encodeURIComponent(`Olá! Usei o leitor de cor no site da Dekorar e encontrei a cor ${hex} (RGB ${r}, ${g}, ${b}). Quero tinta nesse tom (parecido com ${near[0][0]}).`)}`;
    };
    const drawLoupe = (cx, cy, rect) => {
      const s = 12; lctx.imageSmoothingEnabled = false;
      lctx.clearRect(0, 0, 140, 140);
      lctx.drawImage(canvas, Math.round(cx - s / 2), Math.round(cy - s / 2), s, s, 0, 0, 140, 140);
      const k = rect.width / canvas.width;
      loupe.style.left = `${cx * k}px`; loupe.style.top = `${cy * k - 90}px`;
      // etiqueta com o nome da cor logo abaixo do cursor, sem sair da foto
      const px = Math.max(90, Math.min(rect.width - 90, cx * k));
      const py = cy * k + 22 > rect.height - 52 ? cy * k - 190 : cy * k + 22;
      pick.style.left = `${px}px`; pick.style.top = `${py}px`;
      pick.classList.add('is-on');
    };
    const load = src => new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => {
        const max = 900; const k = Math.min(1, max / im.naturalWidth);
        canvas.width = Math.round(im.naturalWidth * k); canvas.height = Math.round(im.naturalHeight * k);
        ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
        img = im; resolve();
      };
      im.onerror = reject;
      im.src = src;
    });
    const fromEvent = e => { const r = canvas.getBoundingClientRect(); const k = canvas.width / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, r }; };
    let dragging = false;
    canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); const p = fromEvent(e); preview(p.x, p.y); drawLoupe(p.x, p.y, p.r); loupe.classList.add('is-on'); });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' && !dragging) return;
      const p = fromEvent(e);
      preview(p.x, p.y);
      drawLoupe(p.x, p.y, p.r); loupe.classList.add('is-on');
    });
    const end = () => { dragging = false; loupe.classList.remove('is-on'); pick.classList.remove('is-on'); };
    canvas.addEventListener('pointerup', e => {
      const p = fromEvent(e); read(p.x, p.y, true);
      // no mouse a lupa continua seguindo o cursor depois do clique
      if (e.pointerType === 'mouse') { dragging = false; preview(p.x, p.y); } else end();
    });
    canvas.addEventListener('pointerleave', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('keydown', e => {
      const step = e.shiftKey ? 40 : 10;
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!mv) return;
      e.preventDefault(); read(point.x + mv[0], point.y + mv[1], false);
      const r = canvas.getBoundingClientRect(); drawLoupe(point.x, point.y, r); loupe.classList.add('is-on');
      clearTimeout(canvas._t); canvas._t = setTimeout(() => { loupe.classList.remove('is-on'); pick.classList.remove('is-on'); }, 900);
    });
    nearEl.addEventListener('click', async e => {
      const b = e.target.closest('[data-tone]'); if (!b) return;
      const ok = await copyText(b.dataset.tone.toUpperCase());
      showToast(ok ? `Código ${b.dataset.tone.toUpperCase()} copiado` : 'Não deu para copiar');
    });
    copyHex.addEventListener('click', async () => confirmCopy(copyHex, await copyText(current)));
    const sources = $$('[data-reader-sources] [data-src]');
    const choose = async (btn, xr, yr) => {
      sources.forEach(s => s.setAttribute('aria-pressed', String(s === btn)));
      await load(btn.dataset.src);
      read(canvas.width * xr, canvas.height * yr, true);
    };
    const defaults = { 0: [0.42, 0.3], 1: [0.62, 0.3], 2: [0.6, 0.7] };
    sources.forEach((s, i) => s.addEventListener('click', () => choose(s, ...(defaults[i] || [0.5, 0.5]))));
    $('[data-reader-file]').addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return;
      const url = URL.createObjectURL(f);
      sources.forEach(s => s.setAttribute('aria-pressed', 'false'));
      try { await load(url); read(canvas.width / 2, canvas.height / 2, true); showToast('Foto carregada. Toque na parede para ler a cor.'); }
      catch { showToast('Não foi possível abrir essa imagem.'); }
      finally { URL.revokeObjectURL(url); }
    });
    // o leitor tem página própria: carrega uma foto de exemplo logo de cara
    if (sources.length) choose(sources[0], ...defaults[0]);
    else {
      const exemplo = reader.dataset.readerDefault || 'assets/img/fachada-tres-coracoes-md.webp';
      load(exemplo).then(() => read(canvas.width * 0.42, canvas.height * 0.3, true)).catch(() => { /* sem foto de exemplo */ });
    }
  }

  /* ---------- Fancy Components: Element Along SVG Path (rota da caminhonete) ---------- */
  const route = $('[data-route]');
  if (route) {
    const path = $('[data-route-path]', route);
    const done = $('[data-route-done]', route);
    const truck = $('[data-truck]', route);
    const cities = $$('.city', route);
    const L = path.getTotalLength();
    done.style.strokeDasharray = `${L}`;
    // posição de cada cidade ao longo da rota
    const cityAt = cities.map(c => {
      const m = c.getAttribute('transform').match(/translate\(([\d.]+) ([\d.]+)\)/);
      const cx = +m[1], cy = +m[2]; let best = 0, bd = Infinity;
      for (let s = 0; s <= L; s += 4) { const pt = path.getPointAtLength(s); const d = Math.hypot(pt.x - cx, pt.y - cy); if (d < bd) { bd = d; best = s; } }
      return best;
    });
    const place = p => {
      const s = L * p;
      done.style.strokeDashoffset = `${L - s}`;
      const a = path.getPointAtLength(Math.max(0, s - 1)), b = path.getPointAtLength(Math.min(L, s + 1));
      const pt = path.getPointAtLength(s);
      let ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const flip = Math.abs(ang) > 90;
      truck.setAttribute('transform', `translate(${pt.x} ${pt.y - 12}) rotate(${flip ? ang + 180 : ang}) scale(${flip ? -1 : 1} 1)`);
      cities.forEach((c, i) => c.classList.toggle('is-lit', s >= cityAt[i] - 2));
    };
    if (canMove) {
      // o trajeto termina (Lavras → Três Corações → Varginha) enquanto o mapa ainda está inteiro na tela
      const svg = $('svg', route);
      const run = p => place(Math.min(1, Math.max(0, p / 0.85)));
      let stop = null;
      const bind = () => {
        stop?.();
        const sticky = getComputedStyle(route).position === 'sticky';
        stop = sticky
          ? M.scroll(run, { target: $('.entrega-grid'), offset: ['start 75%', 'end end'] })
          : M.scroll(run, { target: svg, offset: ['start 95%', 'end 75%'] });
      };
      bind();
      window.matchMedia('(max-width: 900px)').addEventListener('change', bind);
    } else place(1);
  }
  $('[data-city-check]')?.addEventListener('submit', e => {
    e.preventDefault();
    const c = e.target.cidade.value.trim(); if (!c) return;
    const url = `${WA}?text=${encodeURIComponent(`Olá! Vocês fazem entrega em ${c}?`)}`;
    const w = window.open(url, '_blank', 'noopener'); if (!w) window.location.href = url;
  });

  /* ---------- Motion Primitives: Animated Number (clientes atendidos) ---------- */
  const fmtInt = new Intl.NumberFormat('pt-BR');
  $$('[data-count-to]').forEach(el => {
    const to = Number(el.dataset.countTo) || 0, pre = el.dataset.countPrefix || '', suf = el.dataset.countSuffix || '';
    const set = v => { el.textContent = pre + fmtInt.format(Math.round(v)) + suf; };
    if (!canMove || !('IntersectionObserver' in window)) { set(to); return; }
    set(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      M.animate(0, to, { duration: 2.2, ease: EASE, onUpdate: set });
    }, { threshold: 0.6 });
    io.observe(el);
  });

  /* ---------- Mapa real: o iframe tem tamanho fixo (640x520) para a rota bater com as cidades ---------- */
  const gmap = $('.route-map');
  if (gmap && 'ResizeObserver' in window) {
    new ResizeObserver(([e]) => gmap.style.setProperty('--map-k', String(e.contentRect.width / 640))).observe(gmap);
  }
  // o embed do Google às vezes fica em branco se carrega fora da tela: só define o src quando o mapa aparece
  const gframe = $('.route-gmap[data-src]');
  if (gframe) {
    const loadMap = () => { gframe.src = gframe.dataset.src; };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); loadMap(); } }, { rootMargin: '200px' });
      io.observe(gframe.parentElement);
    } else loadMap();
  }

  $$('[data-year]').forEach(el => { el.textContent = String(new Date().getFullYear()); });
})();
