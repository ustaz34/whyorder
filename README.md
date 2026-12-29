# whyorder

**A browser extension that works out why a list is in that order, and marks the items that do not belong there.**

[Türkçe](README.tr.md)

![The panel beside a product list: the rule found is "reviews, high to low", and three sponsored items are marked as moved up](docs/shop-en.png)

"Recommended" products, league tables, "top 20" lists: each has a sorting rule, and it is rarely printed next to the list. Press the button and whyorder reads the list, finds the rule and shows what breaks it. If no rule fits, it says so, and you can still compare the page's order with your own: trustworthy rating, most reviews, cheapest, biggest discount.

(The shop above is a test page with invented products.)

## Install the extension

It is not in the Chrome Web Store yet.

1. [Download the code](https://github.com/ustaz34/whyorder/archive/refs/heads/main.zip) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Open a product search or a page with a table, and press the whyorder button. Press it again, or Esc, to close.

Any Chromium browser should do; it is tested in Chrome.

**Privacy.** It has no access to any page until you press the button, and then only to that tab. It sends nothing anywhere: there is no server, no account and no analytics.

**How it reads a page.** There are no per-site rules, with one exception: a shop that shows "sponsored" as a picture without alt text (Trendyol does) can only be recognised by that picture's file, so those are [listed by hand](extension/read.js). If the shop replaces the file, its ads go unnoticed until the list is updated. It looks for repeated blocks that hold a price or a rating, and for ordinary tables, then reads the name, price, discount, rating, review count, sales and ad label. The reader was checked on one live site: a Trendyol search page (December 2026), where it read name, price, rating and review count for all 36 products. The rest of the testing is on [imitation pages](test/pages), so expect sites it misreads. "Copy table" shows exactly what it read; please attach that to an issue.

## Other ways to use it

- **Page:** open `index.html` and paste a table. No build or server.
- **Command line:** `node bin/whyorder.js list.csv` (`--json`, `--tr`), or pipe a table in.
- **Code:** `const { analyze, describe } = require('./whyorder.js')`

```js
const r = analyze(csvText);
r.verdict;                // 'found' | 'several' | 'none'
describe(r.best);         // "price ÷ reviews (low to high)"
r.rows[4];                // { index: 4, state: 'fits' | 'maybe' | 'out', kept, shift }
```

No runtime dependencies. Node 18+.

## Why this is harder than it looks

**With enough formulas, something always fits.** Ten columns give thousands of candidate rules. whyorder treats a rule as a way to *compress* the order. An arbitrary order of n rows costs log₂(n!) bits. A rule costs the bits needed to name it, plus the bits for its exceptions, plus the bits for ties it leaves open. A rule is reported only if it saves at least log₂(100) bits. The code lengths of all rules satisfy the Kraft inequality, so a randomly ordered list triggers a report with probability at most 1 %, however many rules are tried.

**Which row moved?** In "B, A" either one could have. The smallest set of rows to blame is often not unique, so a row is `out` only if *every* smallest explanation removes it, and `maybe` if only some do.

**Ties are not evidence.** "Sort by in-stock" matches many lists because it says almost nothing. The unexplained order inside each tie is charged to the rule.

**Weights.** For `a + w·b` the order changes only at values of w where two rows swap places. Testing one w between neighbouring swaps covers every possible weight. On longer lists the search is coarse first, then zooms in. You also get the range of weights that fits equally well.

**Numbers.** `1.250` is 1250 or 1.25 depending on who typed it. The whole column decides, never one cell.

**The answer printed in the table.** A "position" column (1, 2, 3 …) would explain any list. It is ignored, and you are told.

## What it looks for

| Family | Example |
|---|---|
| One column | price, low to high |
| Tie-breaks (up to 3 columns) | points, then goal difference, then goals |
| Two columns | a + b, a − b, a × b, a ÷ b |
| Weighted mix, either side logged | rating + 0.2 × log(reviews) |
| Shrunken average | rating pulled towards a typical value when votes are few |

## How well it works

`npm run bench` hides a known rule in synthetic lists (5 columns, 40 lists per cell). Full table: [bench/results.txt](bench/results.txt).

- 25 and 50 rows, with or without two rows moved up: the right rule came first in every list, and every moved row was flagged.
- 12 rows, nothing moved: found, except "rating, then reviews", which came first in 28 % and was listed in 98 %, because twelve rows rarely contain enough ties to tell it from similar rules.
- 12 rows with two moved: mostly silent. Only the single-column rule survives (93 %). That is not enough evidence, and it says so.
- The shrunken average, whose two constants can only be approximated, wrongly flagged 0.15 to 0.5 rows per list.
- 800 shuffled lists: no rule claimed.

These lists contain a rule the program can express. Real rankings often do not.

## Limits

- It sees only the columns you give it. Personalised or machine-learned rankings usually end in "no rule".
- Formulas use at most two columns, and are skipped on tables with more than 12 number columns.
- A marked row is not proof of cheating. Something outside the table may explain it.
- A rule that fits is not proof that the site uses it, only that the order is consistent with it.
- Values rounded on screen can make a correct product or ratio look slightly wrong.
- Only the first 300 rows are read, and in the browser only items already loaded on the page.
- An item sponsored by the shop but not labelled as an ad can only show up as "moved up", without a reason.

## Related work

[RankHow](https://github.com/northeastern-datalab/rankhow) ([paper](https://arxiv.org/abs/2406.11797)) fits linear scoring functions to a given ranking with integer programming, and handles many columns at once. If you need a weight for each of ten attributes, use that. whyorder aims elsewhere: short rules a person can read, rows that do not belong, and silence when the evidence is thin.

## Contributing

Good first additions: time decay (`votes / age^g`), group-then-formula rules, three-column mixes. A new family needs its own share of `FAMILY_BITS`; the shares must still sum to at most 1 or the 1 % guarantee is lost.

`npm test` runs the unit tests. `npm run test:browser` loads the extension into Chrome and presses its button. After changing `whyorder.js`, run `npm run build` to copy it into the extension. MIT licence.
