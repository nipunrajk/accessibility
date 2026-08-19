import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_FILE = path.join(__dirname, "../../data/schedules.json");
const INTERVALS = new Set([60, 180, 360, 720, 1440, 10080]);
const MAX_PER_USER = 20;

let memory = [];

function filePath() {
  return process.env.SCHEDULES_FILE || DEFAULT_FILE;
}

function useMemory() {
  return (
    process.env.NODE_ENV === "test" || process.env.SCHEDULES_IN_MEMORY === "1"
  );
}

async function loadAll() {
  if (useMemory()) return memory;
  try {
    const raw = await readFile(filePath(), "utf8");
    const parsed = JSON.parse(raw);
    memory = Array.isArray(parsed) ? parsed : [];
  } catch {
    memory = [];
  }
  return memory;
}

async function saveAll(rows) {
  memory = rows;
  if (useMemory()) return;
  const dest = filePath();
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, JSON.stringify(rows, null, 2));
}

function publicRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    url: row.url,
    name: row.name,
    intervalMinutes: row.intervalMinutes,
    webhookUrl: row.webhookUrl || "",
    enabled: row.enabled,
    createdAt: row.createdAt,
    nextRunAt: row.nextRunAt,
    lastRunAt: row.lastRunAt,
    lastStatus: row.lastStatus,
    lastScores: row.lastScores || null,
    lastIssueCount: row.lastIssueCount ?? null,
    lastError: row.lastError || null,
  };
}

export function allowedIntervals() {
  return [...INTERVALS];
}

export async function listSchedules(userId) {
  const rows = await loadAll();
  return rows.filter((row) => row.userId === userId).map(publicRow);
}

export async function getSchedule(userId, id) {
  const rows = await loadAll();
  return publicRow(rows.find((row) => row.id === id && row.userId === userId));
}

export async function createSchedule(userId, input) {
  const rows = await loadAll();
  if (rows.filter((row) => row.userId === userId).length >= MAX_PER_USER) {
    const error = new Error("You can have at most 20 schedules");
    error.statusCode = 400;
    throw error;
  }
  const now = new Date().toISOString();
  const intervalMinutes = INTERVALS.has(input.intervalMinutes)
    ? input.intervalMinutes
    : 1440;
  const row = {
    id: randomUUID(),
    userId,
    url: input.url,
    name: String(input.name || input.url).slice(0, 80),
    intervalMinutes,
    webhookUrl: input.webhookUrl || "",
    axeOptions: input.axeOptions || null,
    enabled: input.enabled !== false,
    createdAt: now,
    nextRunAt: input.nextRunAt || now,
    lastRunAt: null,
    lastStatus: null,
    lastScores: null,
    lastIssueCount: null,
    lastError: null,
  };
  await saveAll([...rows, row]);
  return publicRow(row);
}

export async function updateSchedule(userId, id, patch) {
  const rows = await loadAll();
  const index = rows.findIndex((row) => row.id === id && row.userId === userId);
  if (index < 0) return null;
  const current = rows[index];
  const intervalMinutes = INTERVALS.has(patch.intervalMinutes)
    ? patch.intervalMinutes
    : current.intervalMinutes;
  const next = {
    ...current,
    ...(patch.url ? { url: patch.url } : {}),
    ...(patch.name ? { name: String(patch.name).slice(0, 80) } : {}),
    intervalMinutes,
    ...(patch.webhookUrl !== undefined
      ? { webhookUrl: patch.webhookUrl || "" }
      : {}),
    ...(patch.axeOptions !== undefined ? { axeOptions: patch.axeOptions } : {}),
    ...(typeof patch.enabled === "boolean" ? { enabled: patch.enabled } : {}),
  };
  if (
    patch.intervalMinutes &&
    patch.intervalMinutes !== current.intervalMinutes
  ) {
    next.nextRunAt = new Date().toISOString();
  }
  rows[index] = next;
  await saveAll(rows);
  return publicRow(next);
}

export async function deleteSchedule(userId, id) {
  const rows = await loadAll();
  const next = rows.filter((row) => !(row.id === id && row.userId === userId));
  if (next.length === rows.length) return false;
  await saveAll(next);
  return true;
}

export async function listDueSchedules(now = new Date()) {
  const rows = await loadAll();
  const ts = now.toISOString();
  return rows.filter(
    (row) => row.enabled && row.nextRunAt && row.nextRunAt <= ts,
  );
}

export async function recordRun(id, result) {
  const rows = await loadAll();
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return null;
  const current = rows[index];
  const nextRun = new Date(
    Date.now() + current.intervalMinutes * 60 * 1000,
  ).toISOString();
  rows[index] = {
    ...current,
    lastRunAt: new Date().toISOString(),
    nextRunAt: nextRun,
    lastStatus: result.status,
    lastScores: result.scores || current.lastScores,
    lastIssueCount: result.issueCount ?? current.lastIssueCount,
    lastError: result.error || null,
  };
  await saveAll(rows);
  return rows[index];
}

export function _resetScheduleStore() {
  memory = [];
}

export { publicRow };
