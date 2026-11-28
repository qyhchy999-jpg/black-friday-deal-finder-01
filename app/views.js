// HTML for the deal finder, built from the deal data in data.js. Every value
// is escaped before it goes into the page. The board is one dense table so a
// shopper sees product, store, sale price, usual price, discount, signal and
// check time at a glance; a deal page shows the same deal with its evidence.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const pctOff = (d) => Math.round((1 - d.price / d.was) * 100);
const saved = (d) => d.was - d.price;

export const VERDICTS = {
  "new-low": { label: "New low", hint: "Lowest price the sources report" },
  strong: { label: "Strong deal", hint: "A large genuine saving" },
  routine: { label: "Routine sale", hint: "A modest cut that repeats in most sales" },
};

function verdictBadge(d) {
  const v = VERDICTS[d.verdict] || VERDICTS.routine;
  return `<span class="badge ${esc(d.verdict)}" title="${esc(v.hint)}">${esc(v.label)}</span>`;
}

function checkedShort(iso) {
  const d = new Date(iso);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC";
}

function checkedLong(iso) {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

function dealLink(d) {
  return `<a class="deal-link" href="#/deal/${encodeURIComponent(d.id)}">${esc(d.title)}</a>`;
}

export function dealRow(d) {
  return `<tr>
    <td class="product">${dealLink(d)}<span class="cat">${esc(d.category)}</span></td>
    <td>${esc(d.store)}</td>
    <td class="price">${usd(d.price)}</td>
    <td class="was"><s>${usd(d.was)}</s></td>
    <td class="off">-${pctOff(d)}%</td>
    <td>${verdictBadge(d)}</td>
    <td class="checked">${checkedShort(d.checked)}</td>
  </tr>`;
}

export function boardRows(shown) {
  if (shown.length === 0) {
    return `<tr><td colspan="7" class="empty">No deal matches. Clear the search or loosen a filter.</td></tr>`;
  }
  return shown.map(dealRow).join("");
}

export function statsStrip(all, shown) {
  const stores = [...new Set(all.map((d) => d.store))];
  const cats = [...new Set(all.map((d) => d.category))];
  const avg = Math.round(all.reduce((s, d) => s + pctOff(d), 0) / all.length);
  const newLows = all.filter((d) => d.verdict === "new-low").length;
  const best = [...all].sort((a, b) => pctOff(b) - pctOff(a))[0];
  return `<p class="stats"><strong>${all.length} deals</strong> · ${cats.length} categories · ${stores.join(" · ")} · average <strong>${avg}% off</strong> · <strong>${newLows} new lows</strong> · deepest cut ${esc(best.title)} at -${pctOff(best)}% · showing <strong>${shown.length}</strong></p>`;
}

export function boardPage(state, shown) {
  const { categories, stores } = state;
  const catOptions = ["All", ...categories].map((c) => `<option value="${esc(c)}"${state.category === c ? " selected" : ""}>${esc(c)}</option>`).join("");
  const storeOptions = ["All", ...stores].map((s) => `<option value="${esc(s)}"${state.store === s ? " selected" : ""}>${esc(s)}</option>`).join("");
  const discountOptions = [["0", "Any discount"], ["30", "30% off or more"], ["40", "40% off or more"], ["50", "50% off or more"]]
    .map(([v, label]) => `<option value="${v}"${state.minOff === v ? " selected" : ""}>${esc(label)}</option>`).join("");
  const sortOptions = [["saving", "Biggest saving"], ["discount", "Biggest % off"], ["price-low", "Lowest price"], ["price-high", "Highest price"], ["az", "A to Z"]]
    .map(([v, label]) => `<option value="${v}"${state.sort === v ? " selected" : ""}>${esc(label)}</option>`).join("");
  return `
<h1>Black Friday deal finder</h1>
<p class="lede">Real Black Friday and Cyber Monday deals, each read tonight from a deals source that names the store. Every row shows the store, the sale price, the usual price, the discount, whether it is really a deal, and when its price was checked.</p>
${statsStrip(state.all, shown)}
<form class="controls" id="filters" onsubmit="return false">
  <label>Search <input type="search" id="q" value="${esc(state.q)}" placeholder="Try &quot;lego&quot; or &quot;tv&quot;" autocomplete="off"></label>
  <label>Category <select id="category">${catOptions}</select></label>
  <label>Store <select id="store">${storeOptions}</select></label>
  <label>Discount <select id="minOff">${discountOptions}</select></label>
  <label>Sort <select id="sort">${sortOptions}</select></label>
  <label class="check"><input type="checkbox" id="realOnly"${state.realOnly ? " checked" : ""}> Real deals only (new lows + strong)</label>
</form>
<table class="board">
  <thead><tr><th>Deal</th><th>Store</th><th>Price</th><th>Usual</th><th>Off</th><th>Signal</th><th>Checked</th></tr></thead>
  <tbody id="rows">${boardRows(shown)}</tbody>
</table>
<p class="note">Prices change fast over the weekend. Check the price in your cart before you pay; the store link on each deal page goes to the store's own search for the product.</p>`;
}

export function dealPage(d, all) {
  const v = VERDICTS[d.verdict] || VERDICTS.routine;
  const siblings = all.filter((x) => x.category === d.category && x.id !== d.id).slice(0, 4);
  const siblingList = siblings.length
    ? `<h2>More ${esc(d.category)} deals</h2><ul class="more">${siblings.map((x) => `<li>${dealLink(x)} — <strong>${usd(x.price)}</strong> <s>${usd(x.was)}</s> (-${pctOff(x)}%)</li>`).join("")}</ul>`
    : "";
  return `
<p><a href="#/">&larr; All deals</a></p>
<h1>${esc(d.title)}</h1>
<p class="verdict-line">${verdictBadge(d)} <span class="evidence">${esc(d.evidence)}</span></p>
<dl class="detail">
  <dt>Store</dt><dd>${esc(d.store)}</dd>
  <dt>Category</dt><dd>${esc(d.category)}</dd>
  <dt>Sale price</dt><dd><strong>${usd(d.price)}</strong></dd>
  <dt>Usual price</dt><dd><s>${usd(d.was)}</s></dd>
  <dt>You save</dt><dd>${usd(saved(d))} (${pctOff(d)}% off)</dd>
  <dt>Signal</dt><dd><strong>${esc(v.label)}</strong> — ${esc(v.hint)}. ${esc(d.evidence)}</dd>
  <dt>Price checked</dt><dd>${checkedLong(d.checked)}</dd>
  <dt>Read in</dt><dd>${esc(d.source)}</dd>
</dl>
<p><a class="cta" href="${esc(d.url)}" rel="noopener" target="_blank">Find it at ${esc(d.store)} &rarr;</a></p>
${siblingList}`;
}

export function notFoundPage() {
  return `<h1>Not found</h1><p>There is no deal at this address. <a href="#/">See all deals</a>.</p>`;
}
