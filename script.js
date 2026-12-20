"use strict";

const $ = (id) => document.getElementById(id);
const INITIAL_COUNT = 50000;
const ROW_HEIGHT = 34; // Keep in sync with --row-height in style.css.
const MAX_ROWS = 60;
const OVERSCAN = 5;
const STREAM_INTERVAL = 200;
const BATCH_SIZE = 5; // Five records every 200 ms gives 25 per second.
const viewport = $("viewport");
const spacer = $("spacer");
const rows = $("rows");
const logs = [];
let filtered = []; // Indices into logs, in display order.
let matchPositions = []; // Positions in filtered, not indices into logs.
let levels = new Set(); // An empty set means All.
let query = "";
let searchPattern = null;
let searchRevision = 0;
let currentMatch = -1;
let autoScroll = true;
let expectedScrollTop = null;
let streamTimer = null;
let renderFrame = null;
let resumeOnShow = false;

function initializeLogs() {
  const start = Date.now() - INITIAL_COUNT / 25 * 1000;
  for (let i = 0; i < INITIAL_COUNT; i++) {
    logs.push(generateLog(i + 1, new Date(start + i * 40)));
  }
}

// Treat search text as literal text, including punctuation such as [ or *.
function makeSearchPattern(text) {
  if (!text) return null;
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
}

function normalizeLog(log) {
  const validLevels = ["INFO", "WARN", "ERROR", "DEBUG"];
  return {
    id: log?.id ?? "—",
    timestamp: typeof log?.timestamp === "string" ? log.timestamp : "—",
    level: validLevels.includes(log?.level) ? log.level : "INFO",
    message: typeof log?.message === "string" ? log.message : ""
  };
}

function matchesFilters(log) {
  if (levels.size && !levels.has(log.level)) return false;
  if (!searchPattern) return true;
  searchPattern.lastIndex = 0;
  return searchPattern.test(log.message);
}

function updateSpacer() {
  spacer.style.height = `${filtered.length * ROW_HEIGHT}px`;
}

function setScrollTop(top) {
  const old = viewport.scrollTop;
  viewport.scrollTop = Math.max(0, top);
  // Scroll events are asynchronous and can be coalesced by the browser.
  expectedScrollTop = viewport.scrollTop !== old ? viewport.scrollTop : null;
  scheduleRender();
}

function scrollToLatest() {
  autoScroll = true;
  setScrollTop(viewport.scrollHeight - viewport.clientHeight);
  updateFollowStatus();
}

function updateFollowStatus() {
  $("followStatus").textContent = autoScroll ? "Auto-scroll on" : "Auto-scroll off";
  $("latest").hidden = autoScroll;
}

function applyFilters() {
  filtered = [];
  matchPositions = [];
  for (let i = 0; i < logs.length; i++) {
    if (!matchesFilters(logs[i])) continue;
    if (query) matchPositions.push(filtered.length);
    filtered.push(i);
  }
  updateSpacer();
  currentMatch = query && matchPositions.length ? 0 : -1;
  if (currentMatch >= 0) {
    autoScroll = false;
    scrollToMatch();
  } else if (autoScroll) scrollToLatest();
  else setScrollTop(Math.min(viewport.scrollTop, viewport.scrollHeight - viewport.clientHeight));
  updateFollowStatus();
  updateStats();
  updateMatchCount();
  scheduleRender();
}

function searchLogs() {
  query = $("search").value.trim().slice(0, 200);
  searchPattern = makeSearchPattern(query);
  searchRevision++;
  applyFilters();
}

// Render at most 60 rows, even if the viewport is unusually tall.
function getVisibleRange(scrollTop, viewportHeight, totalCount) {
  const first = Math.min(totalCount, Math.max(0, Math.floor(scrollTop / ROW_HEIGHT)));
  const last = Math.min(totalCount, Math.max(first, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT)));
  const visible = Math.min(MAX_ROWS, last - first);
  const before = Math.min(OVERSCAN, first, MAX_ROWS - visible);
  const start = first - before;
  const end = Math.min(totalCount, start + Math.min(MAX_ROWS, visible + before + OVERSCAN));
  return { start, end, offsetY: start * ROW_HEIGHT };
}

function createRow() {
  const row = document.createElement("div");
  row.className = "log-row";
  const timestamp = document.createElement("span");
  timestamp.className = "timestamp";
  const badge = document.createElement("span");
  const message = document.createElement("span");
  message.className = "log-message";
  row.append(timestamp, badge, message);
  row.parts = { timestamp, badge, message };
  return row;
}

// Build text and mark nodes without interpreting any message as HTML.
function highlightMatches(element, text) {
  if (!searchPattern) { element.textContent = text; return; }
  searchPattern.lastIndex = 0;
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  let match;
  while ((match = searchPattern.exec(text)) !== null) {
    fragment.append(document.createTextNode(text.slice(cursor, match.index)));
    const mark = document.createElement("mark");
    mark.textContent = match[0];
    fragment.append(mark);
    cursor = match.index + match[0].length;
  }
  fragment.append(document.createTextNode(text.slice(cursor)));
  element.replaceChildren(fragment);
}

function bindRow(row, logIndex, position) {
  if (row.logIndex !== logIndex || row.revision !== searchRevision) {
    const log = logs[logIndex];
    row.parts.timestamp.textContent = log.timestamp;
    row.parts.badge.className = `badge ${log.level.toLowerCase()}`;
    row.parts.badge.textContent = log.level;
    highlightMatches(row.parts.message, log.message);
    row.logIndex = logIndex;
    row.revision = searchRevision;
  }
  row.classList.toggle("current", currentMatch >= 0 && matchPositions[currentMatch] === position);
}

function renderVisibleLogs() {
  const range = getVisibleRange(viewport.scrollTop, viewport.clientHeight, filtered.length);
  const count = range.end - range.start;
  // Remove surplus nodes before adding any, so the cap holds at every instant.
  while (rows.children.length > count) rows.lastElementChild.remove();
  const fragment = document.createDocumentFragment();
  for (let i = rows.children.length; i < count; i++) fragment.append(createRow());
  rows.append(fragment);
  rows.style.transform = `translateY(${range.offsetY}px)`;
  for (let i = 0; i < count; i++) {
    const position = range.start + i;
    bindRow(rows.children[i], filtered[position], position);
  }
  $("nodeCount").textContent = rows.querySelectorAll(".log-row").length;
}

function scheduleRender() {
  if (renderFrame !== null) return;
  renderFrame = requestAnimationFrame(() => {
    renderFrame = null;
    renderVisibleLogs();
  });
}

function updateStats() {
  $("totalCount").textContent = logs.length.toLocaleString();
  $("filteredCount").textContent = filtered.length.toLocaleString();
}

function updateMatchCount() {
  const count = matchPositions.length;
  $("matchCount").textContent = query ? `Match ${currentMatch + 1} of ${count.toLocaleString()}` : "0 matches";
  $("previous").disabled = !count;
  $("next").disabled = !count;
}

function scrollToMatch() {
  const filteredIndex = matchPositions[currentMatch];
  if (filteredIndex === undefined) return;
  autoScroll = false;
  setScrollTop(filteredIndex * ROW_HEIGHT);
  updateFollowStatus();
  updateMatchCount();
}

function nextMatch() {
  if (!matchPositions.length) return;
  currentMatch = (currentMatch + 1) % matchPositions.length;
  scrollToMatch();
}

function previousMatch() {
  if (!matchPositions.length) return;
  currentMatch = (currentMatch - 1 + matchPositions.length) % matchPositions.length;
  scrollToMatch();
}

function addLog(log) {
  const record = normalizeLog(log);
  const index = logs.length;
  logs.push(record);
  if (!matchesFilters(record)) return;
  if (query) matchPositions.push(filtered.length);
  filtered.push(index);
}

function streamBatch() {
  for (let i = 0; i < BATCH_SIZE; i++) addLog(generateLog(logs.length + 1));
  updateSpacer();
  updateStats();
  updateMatchCount();
  if (autoScroll) scrollToLatest();
  else scheduleRender();
}

function startLogStream() {
  if (streamTimer !== null) return;
  streamTimer = setInterval(streamBatch, STREAM_INTERVAL);
  $("pause").textContent = "Pause Stream";
  $("streamLabel").textContent = "Live stream";
  $("liveStatus").classList.remove("paused");
}

function pauseLogStream() {
  if (streamTimer !== null) clearInterval(streamTimer);
  streamTimer = null;
  $("pause").textContent = "Resume Stream";
  $("streamLabel").textContent = "Stream paused";
  $("liveStatus").classList.add("paused");
}

function resumeLogStream() { startLogStream(); }

viewport.addEventListener("scroll", () => {
  const top = viewport.scrollTop;
  if (expectedScrollTop !== null && Math.abs(top - expectedScrollTop) <= 1) {
    expectedScrollTop = null;
  } else {
    expectedScrollTop = null;
    // Only a user scroll changes follow mode. Two pixels allows rounding.
    autoScroll = viewport.scrollHeight - viewport.clientHeight - top <= 2;
    updateFollowStatus();
  }
  scheduleRender();
}, { passive: true });

$("search").addEventListener("input", searchLogs);
$("pause").addEventListener("click", () => streamTimer === null ? resumeLogStream() : pauseLogStream());
$("latest").addEventListener("click", scrollToLatest);
$("next").addEventListener("click", nextMatch);
$("previous").addEventListener("click", previousMatch);

document.querySelector(".level-buttons").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-level]");
  if (!button) return;
  const level = button.dataset.level;
  if (level === "ALL") levels.clear();
  else if (levels.has(level)) levels.delete(level);
  else levels.add(level);
  document.querySelectorAll("button[data-level]").forEach((item) => {
    item.setAttribute("aria-pressed", String(item.dataset.level === "ALL" ? !levels.size : levels.has(item.dataset.level)));
  });
  applyFilters();
});

const resizeObserver = new ResizeObserver(() => {
  if (autoScroll) scrollToLatest();
  else scheduleRender();
});
resizeObserver.observe(viewport);
window.addEventListener("pagehide", () => {
  resumeOnShow = streamTimer !== null;
  if (streamTimer !== null) clearInterval(streamTimer);
  streamTimer = null;
  if (renderFrame !== null) cancelAnimationFrame(renderFrame);
  renderFrame = null;
  resizeObserver.disconnect();
});
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  resizeObserver.observe(viewport);
  if (resumeOnShow) resumeLogStream();
  scheduleRender();
});

initializeLogs();
applyFilters();
scrollToLatest();
startLogStream();
