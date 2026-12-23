import analysisOrchestrator from "../analysis/analysis-orchestrator.service.js";
import logger from "../../utils/logger.js";
import { sanitizeAxeOptions } from "../../utils/axe-options.js";
import { validateUrl } from "../../utils/validation.js";
import { assertPublicUrl } from "../../utils/url-guard.js";
import { ValidationError } from "../../middleware/errorHandler.js";
import {
  allowedIntervals,
  createSchedule,
  deleteSchedule,
  getSchedule,
  listDueSchedules,
  listSchedules,
  recordRun,
  updateSchedule,
} from "./schedule.store.js";

const ALERT_DROP = 5;
let ticking = false;

export async function sanitizeWebhookUrl(raw) {
  if (!raw) return "";
  const value = String(raw).trim();
  if (!value) return "";
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new ValidationError("Webhook URL is invalid");
  }
  if (parsed.protocol !== "https:") {
    throw new ValidationError("Webhook URL must use HTTPS");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".local") ||
    host === "::1"
  ) {
    throw new ValidationError("Webhook URL cannot point at localhost");
  }
  await assertPublicUrl(parsed.toString(), "Webhook URL");
  return parsed.toString();
}

function parseIntervalMinutes(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  const n = Number(value);
  if (!allowedIntervals().includes(n)) {
    throw new ValidationError(
      "Interval must be 60, 180, 360, 720, 1440, or 10080 minutes",
    );
  }
  return n;
}

export async function createUserSchedule(userId, body) {
  const url = await assertPublicUrl(validateUrl(body.url));
  return createSchedule(userId, {
    url,
    name: body.name,
    intervalMinutes: parseIntervalMinutes(body.intervalMinutes, 1440),
    webhookUrl: await sanitizeWebhookUrl(body.webhookUrl),
    axeOptions: sanitizeAxeOptions(body.axeOptions),
    enabled: body.enabled,
  });
}

export async function updateUserSchedule(userId, id, body) {
  const patch = { ...body };
  delete patch.session;
  if (patch.url) patch.url = await assertPublicUrl(validateUrl(patch.url));
  if (patch.webhookUrl !== undefined) {
    patch.webhookUrl = await sanitizeWebhookUrl(patch.webhookUrl);
  }
  if (patch.axeOptions !== undefined) {
    patch.axeOptions = sanitizeAxeOptions(patch.axeOptions);
  }
  if (patch.intervalMinutes !== undefined) {
    patch.intervalMinutes = parseIntervalMinutes(patch.intervalMinutes);
  }
  return updateSchedule(userId, id, patch);
}

export { listSchedules, getSchedule, deleteSchedule };

async function postWebhook(webhookUrl, payload) {
  if (!webhookUrl) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    // Re-check at send time (DNS may have changed) and never follow redirects.
    await assertPublicUrl(webhookUrl, "Webhook URL");
    await fetch(webhookUrl, {
      redirect: "manual",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    logger.warn("Schedule webhook failed", {
      error: error.message,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function runSchedule(row) {
  logger.info("Running scheduled scan", { id: row.id, url: row.url });
  try {
    await assertPublicUrl(row.url);
    const results = await analysisOrchestrator.analyzeWebsite({
      url: row.url,
      includeAI: false,
      includeAxe: true,
      includePa11y: true,
      includeKeyboard: true,
      axeOptions: row.axeOptions || null,
    });
    const scores = {
      accessibility: Math.round(results.accessibility?.score ?? 0),
      performance: Math.round(results.performance?.score ?? 0),
    };
    const issueCount = results.accessibility?.issues?.length || 0;
    const previous = row.lastScores?.accessibility;
    const dropped =
      typeof previous === "number" &&
      scores.accessibility <= previous - ALERT_DROP;

    const saved = await recordRun(row.id, {
      status: "ok",
      scores,
      issueCount,
    });

    if (row.webhookUrl && (dropped || !row.lastRunAt)) {
      await postWebhook(row.webhookUrl, {
        event: dropped ? "score-drop" : "schedule-complete",
        scheduleId: row.id,
        name: row.name,
        url: row.url,
        scores,
        previousScores: row.lastScores,
        issueCount,
        dropped,
      });
    }

    return saved;
  } catch (error) {
    logger.error("Scheduled scan failed", error, { id: row.id, url: row.url });
    await recordRun(row.id, { status: "error", error: error.message });
    if (row.webhookUrl) {
      await postWebhook(row.webhookUrl, {
        event: "schedule-error",
        scheduleId: row.id,
        name: row.name,
        url: row.url,
        error: error.message,
      });
    }
    return null;
  }
}

export async function runDueSchedules(userId = null) {
  if (ticking) return { ran: 0, skipped: true };
  ticking = true;
  try {
    const due = (await listDueSchedules()).filter(
      (row) => !userId || row.userId === userId,
    );
    let ran = 0;
    for (const row of due) {
      await runSchedule(row);
      ran += 1;
    }
    return { ran, due: due.length };
  } finally {
    ticking = false;
  }
}

export function startScheduleTicker() {
  if (process.env.NODE_ENV === "test") return null;
  const ms = Math.max(
    parseInt(process.env.SCHEDULE_TICK_MS, 10) || 60_000,
    15_000,
  );
  logger.info("Schedule ticker started", { intervalMs: ms });
  return setInterval(() => {
    runDueSchedules().catch((error) => {
      logger.warn("Schedule tick failed", { error: error.message });
    });
  }, ms);
}

export function _resetScheduleRuntime() {
  ticking = false;
}
