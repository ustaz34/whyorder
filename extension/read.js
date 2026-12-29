/*! Finds the lists on a page and reads each one into a table. No site-specific selectors. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.whyorderRead = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const NUM = '\\d[\\d.,]*', CUR = '(?:TL|TRY|USD|EUR|GBP|₺|\\$|€|£)', UNIT = '(?:\\s?(?:bin|B|K|M|Mn))?';
  // The whole text must be a price: "300 TL'ye %10 İndirim" and "17 TL Kupon" are not.
  const PRICE = new RegExp(`^(?:${CUR}\\s?${NUM}|${NUM}\\s?${CUR})$`, 'i');
  const isPrice = t => t.length <= 24 && PRICE.test(t);
  const inScale = s => { const v = parseFloat(s.replace(',', '.')); return v > 0 && v <= 5 ? s : ''; };
  function rating(t) {
    const m = /(\d(?:[.,]\d+)?)\s*(?:out of|\/|von|sur)\s*5(?!\d)/i.exec(t) || /5 (?:yıldız )?üzerinden\s*(\d(?:[.,]\d+)?)/i.exec(t) || /^([0-5][.,]\d)$/.exec(t);
    return m ? inScale(m[1]) : '';
  }
  const REVIEWS = [new RegExp(`^\\((${NUM}${UNIT})\\+?\\)$`, 'i'), new RegExp(`^\\(?(${NUM}${UNIT})\\+?\\)?\\s*(?:değerlendirme|yorum|ratings?|reviews?|bewertungen|avis)`, 'i')];
  const reviews = t => { for (const r of REVIEWS) { const m = r.exec(t); if (m) return m[1]; } return ''; };
  const SOLD = [new RegExp(`(${NUM}${UNIT})\\+?\\s*(?:ürün |adet )?(?:satıldı|sold\\b|bought\\b)`, 'i')];
  const sold = t => { const m = SOLD[0].exec(t); return m ? m[1] : ''; };
  const isAd = t => /^(reklam|sponsorlu(?: ürün)?|sponsored|ad|promoted|anzeige|gesponsert)$/i.test(t);

  // Some shops draw the word "sponsored" as a picture with no useful alt text. The only way to
  // know it is by its file, so this is the one site-specific list here. Check a new entry by eye first.
  const AD_PICTURES = [
    '084d9cce-0c55-4dfa-b34c-8217d11ece7d' // Trendyol, "Sponsorlu" (alt text: "Damga"), seen December 2026
  ];
  const isAdPicture = src => AD_PICTURES.some(id => String(src).includes(id));

  const tidy = s => String(s || '').replace(/[\u200b\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim();
  const words = e => { // text with a space between neighbouring elements ("Brand" + "Model")
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = [];
    while (w.nextNode()) if (!/^(SCRIPT|STYLE|NOSCRIPT)$/.test(w.currentNode.parentNode.nodeName)) out.push(w.currentNode.data);
    return tidy(out.join(' '));
  };
  const short = e => (e.childElementCount > 6 || e.textContent.length > 90 ? '' : tidy(e.textContent));
  const box = e => e.getBoundingClientRect();
  function struck(e, stop) {
    for (let p = e; p && p !== stop; p = p.parentElement) if (/^(S|DEL|STRIKE)$/.test(p.nodeName) || getComputedStyle(p).textDecorationLine.includes('line-through')) return true;
    return false;
  }
  const toNumber = s => { const d = s.replace(/[^\d.,]/g, ''), m = /[.,](\d{1,2})$/.exec(d); return Number((m ? d.slice(0, m.index) : d).replace(/[.,]/g, '') + (m ? '.' + m[1] : '')); };

  function readCard(card) {
    const r = { el: card, name: '', price: '', off: '', rating: '', reviews: '', sold: '', ad: false }, prices = [];
    for (const e of [card, ...card.querySelectorAll('*')]) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(e.nodeName)) continue;
      const t = short(e), label = tidy(e.getAttribute('aria-label') || e.getAttribute('alt') || e.getAttribute('title'));
      if (e.nodeName === 'IMG' && isAdPicture(e.currentSrc || e.src)) r.ad = true;
      if (isPrice(t) && !prices.some(p => p.e.contains(e))) prices.push({ e, t });
      for (const s of [t, label]) {
        if (!s || s.length > 90) continue;
        r.rating ||= rating(s); r.reviews ||= reviews(s); r.sold ||= sold(s); r.ad ||= isAd(s);
      }
    }
    // The price paid is the first one not crossed out; a higher one next to it is the old price.
    const live = prices.find(p => !struck(p.e, card)) || prices[0];
    if (live) {
      r.price = live.t;
      const now = toNumber(live.t), i = prices.indexOf(live), near = [prices[i + 1], prices[i - 1]].filter(Boolean).map(p => toNumber(p.t)).find(x => x > now && x < now * 20);
      r.off = String(near ? Math.round(100 * (1 - now / near)) : 0);
    }
    const head = card.querySelector('h1,h2,h3,h4,h5,[role=heading]'), pic = card.querySelector('img[alt]');
    const links = [...card.querySelectorAll('a,p,span')].map(e => (e.childElementCount < 4 ? words(e) : '')).filter(t => t.length > 7 && t.length < 260 && !isPrice(t) && !/%|₺|\bTL\b/.test(t));
    r.name = (head && words(head)) || links.sort((a, b) => b.length - a.length)[0] || (pic && tidy(pic.alt)) || '';
    return r;
  }

  const looksLikeCard = e => { const b = box(e); return b.width > 80 && b.height > 40 && b.width * b.height > 9000 && !!(e.matches('a[href]') || e.querySelector('a[href],img,h2,h3,h4')); };

  function cardLists() {
    const under = new Map(); // parent -> children that hold a price or a rating
    for (const e of document.body.querySelectorAll('*')) {
      if (e.closest('table')) continue;
      const t = short(e); if (!t || t.length > 24 || !(isPrice(t) || rating(t))) continue;
      for (let c = e, p = e.parentElement, d = 0; p && d < 16; c = p, p = p.parentElement, d++) { if (!under.has(p)) under.set(p, new Set()); under.get(p).add(c); if (p === document.body) break; }
    }
    const cards = new Map();
    for (const [p, kids] of under) { const ok = [...kids].filter(looksLikeCard); if (ok.length >= 2) cards.set(p, ok); }
    // A child that itself holds a list is a shelf (a sponsored strip, a row), not an item.
    const parents = [...cards.keys()], groups = new Map(), sig = e => e.nodeName + '.' + (e.getAttribute('class') || '');
    for (const [p, kids] of cards) {
      const items = kids.filter(k => !parents.some(q => k.contains(q) && cards.get(q).some(looksLikeItem)));
      if (items.length < 2) continue;
      const key = items.length > 6 ? p : sig(p) + '<' + sig(p.parentElement || p); // rows of a grid belong together
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(...items);
    }
    return [...groups.values()].filter(g => g.length >= 6);
  }
  // Inside one product card, "price" and "badge" blocks can look like small cards; a real item has its own link or picture and some height.
  const looksLikeItem = e => { const b = box(e); return b.height > 90 && b.width > 100 && !!(e.matches('a[href]') || e.querySelector('a[href]')); };

  function inReadingOrder(items) {
    const b = new Map(items.map(e => [e, box(e)])), sorted = [...items].sort((p, q) => b.get(p).top - b.get(q).top), rows = [];
    for (const e of sorted) { const r = rows[rows.length - 1]; if (r && b.get(e).top < b.get(r[0]).top + b.get(r[0]).height / 2) r.push(e); else rows.push([e]); }
    const rtl = getComputedStyle(document.body).direction === 'rtl' ? -1 : 1;
    return rows.flatMap(r => r.sort((p, q) => rtl * (b.get(p).left - b.get(q).left)));
  }

  const NAMES = { tr: { name: 'Ürün', price: 'Fiyat', off: 'İndirim', rating: 'Puan', reviews: 'Yorum', sold: 'Satış', ad: 'Reklam', yes: 'Evet', no: 'Hayır' }, en: { name: 'Item', price: 'Price', off: 'Discount', rating: 'Rating', reviews: 'Reviews', sold: 'Sold', ad: 'Ad', yes: 'Yes', no: 'No' } };
  function toTable(records, lang) {
    const N = NAMES[lang] || NAMES.en, n = records.length;
    const keys = ['price', 'off', 'rating', 'reviews', 'sold'].filter(k => records.filter(r => r[k] !== '').length >= n * 0.6);
    const useAd = records.some(r => r.ad) && !records.every(r => r.ad);
    return { keys: ['name', ...keys, ...(useAd ? ['ad'] : [])], header: [N.name, ...keys.map(k => N[k]), ...(useAd ? [N.ad] : [])],
      rows: records.map(r => [r.name, ...keys.map(k => r[k]), ...(useAd ? [r.ad ? N.yes : N.no] : [])]) };
  }

  /** Every list on the page, best first: { kind, items: Element[], header, rows, keys, records } */
  function findLists(lang) {
    const out = [];
    for (const g of cardLists()) {
      const records = inReadingOrder(g).map(readCard).filter(r => r.name), t = toTable(records, lang);
      if (records.length >= 6 && t.keys.length > 1) out.push({ kind: 'cards', items: records.map(r => r.el), records, ...t, score: records.length * t.keys.length });
    }
    for (const t of document.querySelectorAll('table')) {
      const trs = [...t.rows].filter(r => box(r).height > 0 && r.closest('table') === t), width = Math.max(0, ...trs.map(r => r.cells.length));
      const head = trs.find(r => r.cells.length === width && [...r.cells].every(c => c.nodeName === 'TH'));
      const body = trs.filter(r => r !== head && r.cells.length === width && r.querySelector('td') && ![...r.cells].some(c => c.colSpan > 1));
      if (body.length < 6 || width < 2) continue;
      const header = head ? [...head.cells].map((c, i) => words(c) || `#${i + 1}`) : Array.from({ length: width }, (_, i) => `#${i + 1}`);
      out.push({ kind: 'table', items: body, header, keys: [], rows: body.map(r => [...r.cells].map(c => words(c).replace(/\[\w+\]/g, '').trim())), score: body.length * width * 0.8 });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  return { findLists, _test: { isPrice, rating, reviews, sold, isAd, isAdPicture, toNumber } };
});
