"use strict";

/* ===== Configuration ===== */
const STORAGE_KEY = "expenseTracker.transactions";
const THEME_KEY = "expenseTracker.theme";
const CURRENCY = { locale: "en-USD", code: "USD" };

const CATEGORIES = {
  expense: [
    { name: "Food", icon: "🍔" },
    { name: "Transport", icon: "🚌" },
    { name: "Bills", icon: "💡" },
    { name: "Shopping", icon: "🛍️" },
    { name: "Health", icon: "💊" },
    { name: "Education", icon: "📚" },
    { name: "Entertainment", icon: "🎬" },
    { name: "Rent", icon: "🏠" },
    { name: "Siblings", icon: "💰" },
    { name: "Other", icon: "📦" }
  ],
  income: [
    { name: "Salary", icon: "💼" },
    { name: "Business", icon: "🏪" },
    { name: "Gift", icon: "🎁" },
    { name: "Investment", icon: "📈" },
    { name: "Other", icon: "💰" },
    { name: "Bank", icon: "💰" }
  ]
};

/* ===== DOM references ===== */
const $ = (id) => document.getElementById(id);
const form = $("transactionForm");
const descInput = $("description");
const amountInput = $("amount");
const categorySelect = $("category");
const descError = $("descError");
const amountError = $("amountError");
const listEl = $("list");
const emptyEl = $("empty");
const emptyText = $("emptyText");
const searchInput = $("search");
const dialog = $("confirmDialog");
const toastEl = $("toast");

/* ===== State ===== */
let transactions = loadTransactions();
let activeFilter = "all";
let searchTerm = "";
let pendingDeleteId = null;
let toastTimer = null;

/* ===== Storage ===== */
function loadTransactions() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  } catch (e) {
    showToast("Could not save data. Storage may be full or disabled.");
  }
}

/* ===== Helpers ===== */
const formatter = new Intl.NumberFormat(CURRENCY.locale, {
  style: "currency",
  currency: CURRENCY.code,
  minimumFractionDigits: 2
});
const formatMoney = (n) => formatter.format(n);

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) +
    ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function getIcon(tx) {
  const found = CATEGORIES[tx.type].find((c) => c.name === tx.category);
  return found ? found.icon : (tx.type === "income" ? "💰" : "📦");
}

function currentType() {
  return form.elements.type.value;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2400);
}

/* ===== Category dropdown ===== */
function fillCategories() {
  categorySelect.innerHTML = "";
  CATEGORIES[currentType()].forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.name;
    opt.textContent = c.icon + " " + c.name;
    categorySelect.appendChild(opt);
  });
}

/* ===== Dashboard ===== */
function updateDashboard() {
  const income = transactions.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = transactions.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;

  const balanceEl = $("balance");
  balanceEl.textContent = formatMoney(balance);
  balanceEl.classList.toggle("negative", balance < 0);
  $("totalIncome").textContent = formatMoney(income);
  $("totalExpense").textContent = formatMoney(expense);

  const pct = income > 0 ? Math.min(100, Math.round((expense / income) * 100)) : (expense > 0 ? 100 : 0);
  $("meterFill").style.width = pct + "%";
  $("meterNote").textContent = pct + "% of income spent";

  $("balanceNote").textContent = transactions.length === 0
    ? "Add a transaction to get started"
    : balance < 0 ? "You are spending more than you earn" : "You are in good standing";
}

/* ===== Transaction list ===== */
function renderList() {
  const term = searchTerm.trim().toLowerCase();
  const visible = transactions.filter((t) => {
    const matchType = activeFilter === "all" || t.type === activeFilter;
    const matchText = !term ||
      t.description.toLowerCase().includes(term) ||
      (t.category || "").toLowerCase().includes(term);
    return matchType && matchText;
  });

  listEl.innerHTML = "";
  $("count").textContent = transactions.length;

  emptyEl.hidden = visible.length > 0;
  if (visible.length === 0) {
    emptyText.textContent = transactions.length === 0
      ? "No transactions yet. Add your first one!"
      : "No transactions match your search or filter.";
  }

  visible.forEach((t) => {
    const li = document.createElement("li");
    li.className = "item " + t.type;

    const icon = document.createElement("div");
    icon.className = "item-icon";
    icon.textContent = getIcon(t);

    const main = document.createElement("div");
    main.className = "item-main";

    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = t.description;
    title.title = t.description;

    const meta = document.createElement("div");
    meta.className = "item-meta";
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = t.type;
    const cat = document.createElement("span");
    cat.textContent = t.category || "";
    const date = document.createElement("span");
    date.textContent = formatDate(t.date);
    meta.append(badge);
    if (t.category) meta.append(cat);
    meta.append(date);
    main.append(title, meta);

    const side = document.createElement("div");
    side.className = "item-side";
    const amount = document.createElement("span");
    amount.className = "amount";
    amount.textContent = (t.type === "income" ? "+" : "-") + formatMoney(t.amount);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "del";
    del.setAttribute("aria-label", "Delete " + t.description);
    del.dataset.id = t.id;
    del.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>';

    side.append(amount, del);
    li.append(icon, main, side);
    listEl.appendChild(li);
  });
}

function render() {
  updateDashboard();
  renderList();
}

/* ===== Add transaction ===== */
function validate() {
  let ok = true;
  descError.textContent = "";
  amountError.textContent = "";
  descInput.classList.remove("invalid");
  amountInput.classList.remove("invalid");

  if (descInput.value.trim() === "") {
    descError.textContent = "Please enter a description.";
    descInput.classList.add("invalid");
    ok = false;
  }
  const amt = parseFloat(amountInput.value);
  if (isNaN(amt) || amt <= 0) {
    amountError.textContent = "Enter an amount greater than 0.";
    amountInput.classList.add("invalid");
    ok = false;
  }
  return ok;
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!validate()) {
    (descInput.classList.contains("invalid") ? descInput : amountInput).focus();
    return;
  }

  const tx = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    description: descInput.value.trim(),
    amount: Math.round(parseFloat(amountInput.value) * 100) / 100,
    type: currentType(),
    category: categorySelect.value,
    date: new Date().toISOString()
  };

  transactions.unshift(tx);
  saveTransactions();
  render();

  form.reset();
  fillCategories();
  descInput.focus();
  showToast((tx.type === "income" ? "Income" : "Expense") + " added");
});

[descInput, amountInput].forEach((input) =>
  input.addEventListener("input", () => {
    input.classList.remove("invalid");
    (input === descInput ? descError : amountError).textContent = "";
  })
);

form.elements.type.forEach
  ? form.elements.type.forEach((r) => r.addEventListener("change", fillCategories))
  : null;

/* ===== Delete transaction ===== */
listEl.addEventListener("click", (e) => {
  const btn = e.target.closest(".del");
  if (!btn) return;
  const tx = transactions.find((t) => t.id === btn.dataset.id);
  if (!tx) return;
  pendingDeleteId = tx.id;
  $("confirmText").textContent = 'Remove "' + tx.description + '" (' + formatMoney(tx.amount) + ")? Your balance will be recalculated.";
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else if (window.confirm("Delete this transaction?")) {
    deletePending();
  }
});

dialog.addEventListener("close", () => {
  if (dialog.returnValue === "confirm") deletePending();
  pendingDeleteId = null;
  dialog.returnValue = "";
});

function deletePending() {
  if (!pendingDeleteId) return;
  transactions = transactions.filter((t) => t.id !== pendingDeleteId);
  saveTransactions();
  render();
  showToast("Transaction deleted");
}

/* ===== Filters & search ===== */
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    activeFilter = chip.dataset.filter;
    renderList();
  });
});

searchInput.addEventListener("input", () => {
  searchTerm = searchInput.value;
  renderList();
});

/* ===== Theme ===== */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0e1020" : "#4f46e5");
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved || (prefersDark ? "dark" : "light"));
}

$("themeToggle").addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
});

/* ===== Init ===== */
initTheme();
fillCategories();
render();
