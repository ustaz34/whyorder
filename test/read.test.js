const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { _test: r } = require('../extension/read.js');
test('the extension ships the same engine', () => assert.equal(fs.readFileSync(path.join(__dirname, '../extension/whyorder.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../whyorder.js'), 'utf8'), 'run npm run build'));
test('prices, and things that only look like prices', () => {
  for (const t of ['503,86 TL', '1.299 TL', '₺1.299,90', '$26.50', '12 €']) assert.ok(r.isPrice(t), t);
  for (const t of ["300 TL'ye %10 İndirim", '17 TL Kupon', '-%20', '4.2', '(6458)', 'Sepette %25 İndirim']) assert.ok(!r.isPrice(t), t);
  assert.equal(r.toNumber('1.299,90 TL'), 1299.9); assert.equal(r.toNumber('$1,299'), 1299); assert.equal(r.toNumber('6.374 TL'), 6374);
});
test('ratings, review counts, sales, ads', () => {
  assert.equal(r.rating('3.9 out of 5'), '3.9'); assert.equal(r.rating('5 üzerinden 4,3'), '4,3'); assert.equal(r.rating('4,5 / 5'), '4,5'); assert.equal(r.rating('4.0'), '4.0');
  assert.equal(r.rating('8.6'), ''); assert.equal(r.rating('1 of 4'), ''); assert.equal(r.rating('4 / 50'), '');
  assert.equal(r.reviews('(6458)'), '6458'); assert.equal(r.reviews('1,234 ratings'), '1,234'); assert.equal(r.reviews('(2,3B)'), '2,3B'); assert.equal(r.reviews('250+ ürün'), '');
  assert.equal(r.sold('Son 3 günde 1B+ ürün satıldı!'), '1B'); assert.equal(r.sold('3 günde 1,8B kişi ekledi!'), ''); assert.equal(r.sold('10K+ bought in past month'), '10K');
  assert.ok(r.isAd('Reklam') && r.isAd('Sponsored') && !r.isAd('Reklamsız'));
  assert.ok(r.isAdPicture('https://cdn.example/stamp/084d9cce-0c55-4dfa-b34c-8217d11ece7d.png') && !r.isAdPicture('https://cdn.example/stamp/other.png'));
});
