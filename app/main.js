// The deal finder: one board and one page per deal, on hash routes. The
// board is in data.js, so the site needs no network to show anything; each
// deal links out to its store. Search and filters re-render the rows in
// place; sorting re-orders them. window.__shotReady is false while a page
// renders and true once it is on screen, so a screenshot script knows when
// to capture.
//
//   #/            the board, with search and filters
//   #/deal/<id>   one deal

import { deals } from "./data.js";
import { boardPage, boardRows, dealPage, notFoundPage, statsStrip } from "./views.js";

const app = document.getElementById("app");

const CATEGORIES = [...new Set(deals.map((d) => d.category))].sort();
const STORES = [...new Set(deals.map((d) => d.store))].sort();

const state = {
  all: deals,
  categories: CATEGORIES,
  stores: STORES,
  q: "",
  category: "All",
  store: "All",
  minOff: "0",
  sort: "saving",
  realOnly: false,
};

function discountOf(d) {
  return Math.round((1 - d.price / d.was) * 100);
}

function applyFilters() {
  const q = state.q.trim().toLowerCase();
  let shown = deals.filter((d) => {
    if (q !== "" && !`${d.title} ${d.store} ${d.category}`.toLowerCase().includes(q)) return false;
    if (state.category !== "All" && d.category !== state.category) return false;
    if (state.store !== "All" && d.store !== state.store) return false;
    if (discountOf(d) < Number(state.minOff)) return false;
    if (state.realOnly && d.verdict === "routine") return false;
    return true;
  });
  const by = {
    saving: (a, b) => b.was - b.price - (a.was - a.price),
    discount: (a, b) => discountOf(b) - discountOf(a),
    "price-low": (a, b) => a.price - b.price,
    "price-high": (a, b) => b.price - a.price,
    az: (a, b) => a.title.localeCompare(b.title),
  };
  shown = [...shown].sort(by[state.sort] || by.saving);
  return shown;
}

function renderBoard() {
  const shown = applyFilters();
  document.title = "Black Friday deal finder";
  app.innerHTML = boardPage(state, shown);
  const rows = app.querySelector("#rows");
  const form = app.querySelector("#filters");
  const read = () => {
    state.q = form.querySelector("#q").value;
    state.category = form.querySelector("#category").value;
    state.store = form.querySelector("#store").value;
    state.minOff = form.querySelector("#minOff").value;
    state.sort = form.querySelector("#sort").value;
    state.realOnly = form.querySelector("#realOnly").checked;
  };
  const refresh = () => {
    read();
    const next = applyFilters();
    rows.innerHTML = boardRows(next);
    const stats = app.querySelector(".stats");
    if (stats) stats.outerHTML = statsStrip(state.all, next);
  };
  form.addEventListener("input", refresh);
  form.addEventListener("change", refresh);
}

function render() {
  window.__shotReady = false;
  const match = location.hash.match(/^#\/deal\/([^/?]+)/);
  if (match) {
    const found = deals.find((d) => d.id === decodeURIComponent(match[1]));
    document.title = `${found ? found.title : "Not found"} | Black Friday deal finder`;
    app.innerHTML = found ? dealPage(found, deals) : notFoundPage();
  } else {
    renderBoard();
  }
  window.scrollTo(0, 0);
  window.__shotReady = true;
}

window.addEventListener("hashchange", render);
render();
