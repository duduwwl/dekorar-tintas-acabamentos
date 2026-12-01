/* Dekorar — textos, fotos e cores editáveis pela área da equipe.
   Lê a linha "home" de site_settings e aplica:
   - cores: tokens do tema (--orange, --ink, --paper, …);
   - textos: elementos com data-cms (chaves antigas, continuam valendo);
   - conteudo: qualquer texto ou foto do site, por página e por caminho do elemento.
   Sem configuração salva, o site fica como está no HTML. */
(() => {
  'use strict';
  const CACHE = 'dekorar-site-cfg';
  // chaves antigas (laranja/escuro/fundo) e os tokens completos do tema
  const COLORS = {
    laranja: '--orange', escuro: '--ink', fundo: '--paper',
    paper: '--paper', white: '--white', concrete: '--concrete', ink: '--ink', 'ink-2': '--ink-2',
    orange: '--orange', 'orange-text': '--orange-text', graphite: '--graphite',
    'on-dark': '--on-dark', 'on-dark-2': '--on-dark-2'
  };
  const isHex = v => /^#[0-9a-f]{6}$/i.test(String(v || ''));
  // só caminho do próprio site ou endereço https: uma linha adulterada no banco não injeta nada estranho
  const fotoOk = v => /^assets\/[\w./-]+$/.test(String(v || '')) || /^https:\/\/[\w./-]+$/.test(String(v || ''));

  /* ---------- caminho estável de um elemento (o mesmo no site e no editor) ---------- */
  const TAGS_TEXTO = 'H1,H2,H3,H4,H5,H6,P,SPAN,STRONG,EM,SMALL,LI,DT,DD,A,BUTTON,FIGCAPTION,LABEL,SUMMARY,BLOCKQUOTE,TD,TH,B,I,MARK,S,OUTPUT'.split(',');
  const ehTexto = el => TAGS_TEXTO.includes(el.tagName) && el.children.length === 0 && el.textContent.trim() !== '';
  const ehFoto = el => el.tagName === 'IMG';

  function caminho(el) {
    const partes = [];
    let n = el;
    while (n && n.nodeType === 1 && n.tagName !== 'BODY' && n.parentNode && n.parentNode.nodeType === 1) {
      const pai = n.parentNode;
      const iguais = [...pai.children].filter(c => c.tagName === n.tagName);
      partes.unshift(iguais.length > 1 ? `${n.tagName.toLowerCase()}:${iguais.indexOf(n) + 1}` : n.tagName.toLowerCase());
      n = pai;
    }
    return partes.join('>');
  }

  function porCaminho(doc, chave) {
    let n = doc.body || doc;
    for (const parte of String(chave).split('>')) {
      const [tag, idx] = parte.split(':');
      const iguais = [...n.children].filter(c => c.tagName.toLowerCase() === tag);
      n = iguais[(Number(idx) || 1) - 1];
      if (!n) return null;
    }
    return n;
  }

  // lista o que dá para editar num documento (o site ou uma página buscada pelo editor)
  function editaveis(doc) {
    const itens = [];
    (doc.body || doc).querySelectorAll('*').forEach(el => {
      if (el.closest('script,style,template,svg,[data-nao-editar]')) return;
      if (ehFoto(el)) itens.push({ tipo: 'foto', chave: caminho(el), valor: el.getAttribute('src') || '', alt: el.getAttribute('alt') || '' });
      else if (ehTexto(el)) itens.push({ tipo: 'texto', chave: caminho(el), valor: el.textContent.trim(), tag: el.tagName.toLowerCase() });
    });
    return itens;
  }

  const pagina = () => (location.pathname.split('/').pop() || 'index.html').toLowerCase() || 'index.html';

  /* ---------- aplicação no site ---------- */
  // mapa montado com o DOM ainda como veio do HTML: outros scripts só rodam depois deste
  let mapa = null;
  function montaMapa() {
    if (mapa) return mapa;
    mapa = new Map();
    if (!document.body) return mapa;
    document.body.querySelectorAll('img,' + TAGS_TEXTO.join(',')).forEach(el => {
      if (ehFoto(el) || ehTexto(el)) mapa.set(caminho(el), el);
    });
    return mapa;
  }

  function applyColors(cfg) {
    const cores = cfg.cores || {};
    Object.entries(cores).forEach(([chave, valor]) => {
      const token = COLORS[chave] || (/^--[\w-]+$/.test(chave) ? chave : null);
      if (token && isHex(valor)) document.documentElement.style.setProperty(token, valor);
    });
  }

  function limpaEfeito(el) {
    el.classList.remove('rv-words');
    el.style.opacity = '1';
    el.style.filter = 'none';
    el.style.transform = 'none';
  }

  function applyTexts(cfg) {
    const textos = cfg.textos || {};
    document.querySelectorAll('[data-cms]').forEach(el => {
      const novo = textos[el.dataset.cms];
      if (typeof novo !== 'string' || !novo.trim()) return;
      el.textContent = novo;
      limpaEfeito(el);
      if (el.dataset.countTo) {
        const n = novo.replace(/\D/g, '');
        if (n) el.dataset.countTo = n;
      }
    });
  }

  function applyConteudo(cfg) {
    const daPagina = (cfg.conteudo || {})[pagina()];
    if (!daPagina) return;
    const m = montaMapa();
    Object.entries(daPagina).forEach(([chave, valor]) => {
      const el = m.get(chave);
      if (!el || typeof valor !== 'string' || !valor.trim()) return;
      if (ehFoto(el)) {
        if (!fotoOk(valor)) return;
        el.setAttribute('src', valor);
        el.removeAttribute('srcset');
      } else {
        el.textContent = valor;
        limpaEfeito(el);
        if (el.dataset.countTo) {
          const n = valor.replace(/\D/g, '');
          if (n) el.dataset.countTo = n;
        }
      }
    });
  }

  function apply(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    applyColors(cfg);
    const resto = () => { applyTexts(cfg); applyConteudo(cfg); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resto, { once: true });
    else resto();
  }

  // o editor da área da equipe usa as mesmas funções, para as chaves baterem
  window.DekorarCMS = { caminho, porCaminho, editaveis, pagina, COLORS };

  // o mapa é montado agora, com o DOM ainda igual ao HTML (os outros scripts rodam depois deste)
  montaMapa();

  // 1) o que já foi visto neste navegador entra na hora, para não piscar
  try { apply(JSON.parse(localStorage.getItem(CACHE) || 'null')); } catch { /* sem cache */ }

  // 2) depois busca o que está salvo no banco
  let tentativas = 0;
  (function esperaDB() {
    const db = window.DekorarDB;
    if (!db || !db.getSettings) {
      if (tentativas++ > 60) return;
      setTimeout(esperaDB, 50);
      return;
    }
    db.getSettings().then(cfg => {
      apply(cfg);
      try { localStorage.setItem(CACHE, JSON.stringify(cfg || {})); } catch { /* sem armazenamento */ }
    }).catch(() => { /* site segue com o conteúdo do HTML */ });
  })();
})();
