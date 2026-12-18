const STORAGE_KEY = "lymec-gender-watch-pages-v1";
const THEME_KEY = "lymec-gender-watch-theme";
const MAX_VISIBLE_ENTRIES = 8;

const elements = {
  firstTime: document.querySelector("#firstTimeCheckbox"),
  comment: document.querySelector("#commentInput"),
  headerTotal: document.querySelector("#headerTotal"),
  totalCount: document.querySelector("#totalCount"),
  totalFirstTime: document.querySelector("#totalFirstTime"),
  manCount: document.querySelector("#manCount"),
  manFirstTime: document.querySelector("#manFirstTime"),
  womanCount: document.querySelector("#womanCount"),
  womanFirstTime: document.querySelector("#womanFirstTime"),
  otherCount: document.querySelector("#otherCount"),
  otherFirstTime: document.querySelector("#otherFirstTime"),
  manPercent: document.querySelector("#manPercent"),
  womanPercent: document.querySelector("#womanPercent"),
  otherPercent: document.querySelector("#otherPercent"),
  manBar: document.querySelector("#manBar"),
  womanBar: document.querySelector("#womanBar"),
  otherBar: document.querySelector("#otherBar"),
  historyList: document.querySelector("#historyList"),
  emptyState: document.querySelector("#emptyState"),
  undoButton: document.querySelector("#undoButton"),
  exportButton: document.querySelector("#exportButton"),
  resetButton: document.querySelector("#resetButton"),
  resetDialog: document.querySelector("#resetDialog"),
  confirmResetButton: document.querySelector("#confirmResetButton"),
  themeButton: document.querySelector("#themeButton"),
  toast: document.querySelector("#toast"),
  storageStatus: document.querySelector("#storageStatus"),
  storageStatusText: document.querySelector("#storageStatusText"),
};

let entries = loadEntries();
let toastTimer;

function loadEntries() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(stored)) return [];
    return stored
      .filter(
        (entry) =>
          entry &&
          (entry.gender === "Man" || entry.gender === "Woman" || entry.gender === "Other") &&
          typeof entry.firstTime === "boolean" &&
          typeof entry.timestamp === "string" &&
          Number.isFinite(Date.parse(entry.timestamp)) &&
          (entry.comment === undefined || typeof entry.comment === "string"),
      )
      .map((entry) => ({
        ...entry,
        comment: typeof entry.comment === "string" ? entry.comment.slice(0, 160) : "",
      }));
  } catch {
    return [];
  }
}

function saveEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    setStorageStatus("saved", "Saved in this browser - export CSV for a separate backup");
  } catch (error) {
    console.error("Browser storage failed:", error);
    setStorageStatus("error", "Browser storage failed - export CSV now");
  }
}

function setStorageStatus(state, message) {
  elements.storageStatus.dataset.state = state;
  elements.storageStatusText.textContent = message;
}

function count(gender, firstTimeOnly = false) {
  return entries.filter(
    (entry) => entry.gender === gender && (!firstTimeOnly || entry.firstTime),
  ).length;
}

function calculatePercentages(counts, total) {
  if (!total) return counts.map(() => 0);

  const exact = counts.map((value) => (value / total) * 100);
  const percentages = exact.map(Math.floor);
  let remainder = 100 - percentages.reduce((sum, value) => sum + value, 0);
  const priority = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);

  for (let index = 0; index < remainder; index += 1) {
    percentages[priority[index].index] += 1;
  }
  return percentages;
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function render() {
  const total = entries.length;
  const men = count("Man");
  const women = count("Woman");
  const other = count("Other");
  const firstTimers = entries.filter((entry) => entry.firstTime).length;
  const menFirstTime = count("Man", true);
  const womenFirstTime = count("Woman", true);
  const otherFirstTime = count("Other", true);
  const [menShare, womenShare, otherShare] = calculatePercentages(
    [men, women, other],
    total,
  );

  elements.headerTotal.textContent = total;
  elements.totalCount.textContent = total;
  elements.totalFirstTime.textContent = `${firstTimers} first-time ${firstTimers === 1 ? "delegate" : "delegates"}`;
  elements.manCount.textContent = men;
  elements.manFirstTime.textContent = `${menFirstTime} first-time`;
  elements.womanCount.textContent = women;
  elements.womanFirstTime.textContent = `${womenFirstTime} first-time`;
  elements.otherCount.textContent = other;
  elements.otherFirstTime.textContent = `${otherFirstTime} first-time`;
  elements.manPercent.textContent = `${menShare}%`;
  elements.womanPercent.textContent = `${womenShare}%`;
  elements.otherPercent.textContent = `${otherShare}%`;
  elements.manBar.style.width = `${menShare}%`;
  elements.womanBar.style.width = `${womenShare}%`;
  elements.otherBar.style.width = `${otherShare}%`;

  const hasEntries = total > 0;
  elements.undoButton.disabled = !hasEntries;
  elements.exportButton.disabled = !hasEntries;
  elements.resetButton.disabled = !hasEntries;
  elements.emptyState.hidden = hasEntries;

  elements.historyList.replaceChildren(
    ...entries
      .slice(-MAX_VISIBLE_ENTRIES)
      .reverse()
      .map((entry, visibleIndex) => createHistoryItem(entry, total - visibleIndex)),
  );
}

function createHistoryItem(entry, number) {
  const item = document.createElement("li");
  item.className = "history-item";

  const entryNumber = document.createElement("span");
  entryNumber.className = "history-number";
  entryNumber.textContent = `#${number}`;

  const person = document.createElement("div");
  person.className = "history-person";
  const gender = document.createElement("strong");
  gender.textContent = entry.gender;
  person.append(gender);

  if (entry.firstTime) {
    const badge = document.createElement("span");
    badge.className = "first-time-badge";
    badge.textContent = "First-time";
    person.append(badge);
  }

  if (entry.comment) {
    const comment = document.createElement("span");
    comment.className = "history-comment";
    comment.textContent = entry.comment;
    comment.title = entry.comment;
    person.append(comment);
  }

  const time = document.createElement("time");
  time.className = "history-time";
  time.dateTime = entry.timestamp;
  time.textContent = formatTime(entry.timestamp);

  item.append(entryNumber, person, time);
  return item;
}

function recordEntry(gender) {
  const isFirstTime = elements.firstTime.checked;
  const comment = elements.comment.value.trim();
  entries.push({
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    gender,
    firstTime: isFirstTime,
    comment,
    timestamp: new Date().toISOString(),
  });
  elements.firstTime.checked = false;
  elements.comment.value = "";
  saveEntries();
  render();
  showToast(`${gender}${isFirstTime ? " · first-time delegate" : ""} recorded`);
}

function undoLast() {
  const removed = entries.pop();
  if (!removed) return;
  saveEntries();
  render();
  showToast(`Last ${removed.gender.toLowerCase()} entry removed`);
}

function resetSession() {
  entries = [];
  elements.firstTime.checked = false;
  elements.comment.value = "";
  saveEntries();
  render();
  showToast("Session cleared from this browser");
}

function exportCsv() {
  const header = ["Entry", "Gender", "First-time delegate", "Comment", "Date", "Time"];
  const rows = entries.map((entry, index) => {
    const date = new Date(entry.timestamp);
    return [
      index + 1,
      entry.gender,
      entry.firstTime ? "Yes" : "No",
      entry.comment || "",
      date.toLocaleDateString(),
      date.toLocaleTimeString(),
    ];
  });
  const csv = [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  const dateLabel = new Date().toISOString().slice(0, 10);
  link.href = URL.createObjectURL(blob);
  link.download = `lymec-gender-watch-${dateLabel}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
  showToast("CSV exported");
}

function csvCell(value) {
  const text = String(value).replaceAll('"', '""');
  return `"${text}"`;
}

function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 1800);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Theme controls still work when browser storage is unavailable.
  }
  const nextTheme = theme === "dark" ? "light" : "dark";
  elements.themeButton.setAttribute("aria-label", `Use ${nextTheme} theme`);
}

function initializeTheme() {
  let saved;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    setStorageStatus("error", "Browser storage unavailable - export CSV before leaving");
  }
  const preferred = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  setTheme(saved === "light" || saved === "dark" ? saved : preferred);
}

document.querySelectorAll("[data-gender]").forEach((button) => {
  button.addEventListener("click", () => recordEntry(button.dataset.gender));
});

elements.undoButton.addEventListener("click", undoLast);
elements.exportButton.addEventListener("click", exportCsv);
elements.resetButton.addEventListener("click", () => elements.resetDialog.showModal());
elements.confirmResetButton.addEventListener("click", resetSession);
elements.themeButton.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(nextTheme);
});

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || elements.resetDialog.open) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === "INPUT" || activeTag === "BUTTON") return;

  if (event.key.toLowerCase() === "m") recordEntry("Man");
  if (event.key.toLowerCase() === "w") recordEntry("Woman");
  if (event.key.toLowerCase() === "o") recordEntry("Other");
  if (event.key.toLowerCase() === "f") {
    elements.firstTime.checked = !elements.firstTime.checked;
    showToast(`First-time ${elements.firstTime.checked ? "on" : "off"}`);
  }
});

window.addEventListener("beforeunload", (event) => {
  if (entries.length === 0) return;
  event.preventDefault();
  event.returnValue = "";
});

initializeTheme();
render();
