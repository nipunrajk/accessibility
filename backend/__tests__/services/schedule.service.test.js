import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createUserSchedule,
  sanitizeWebhookUrl,
  runSchedule,
  runDueSchedules,
  _resetScheduleRuntime,
} from "../../services/schedules/schedule.service.js";
import {
  createSchedule,
  _resetScheduleStore,
} from "../../services/schedules/schedule.store.js";
import analysisOrchestrator from "../../services/analysis/analysis-orchestrator.service.js";
import { ValidationError } from "../../middleware/errorHandler.js";

vi.mock("../../services/analysis/analysis-orchestrator.service.js", () => ({
  default: {
    analyzeWebsite: vi.fn(),
  },
}));

vi.mock("node:dns/promises", () => ({
  default: {
    lookup: vi.fn(async (host) =>
      host === "internal.example.com"
        ? [{ address: "10.0.0.5", family: 4 }]
        : [{ address: "93.184.216.34", family: 4 }],
    ),
  },
}));

vi.mock("../../utils/logger.js", () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe("schedule.service", () => {
  beforeEach(() => {
    _resetScheduleStore();
    _resetScheduleRuntime();
    vi.clearAllMocks();
    global.fetch = vi.fn().mockResolvedValue({ ok: true });
  });

  it("rejects non-HTTPS, localhost and private-network webhooks", async () => {
    await expect(
      sanitizeWebhookUrl("http://hooks.example.com"),
    ).rejects.toThrow(ValidationError);
    await expect(sanitizeWebhookUrl("https://localhost/hook")).rejects.toThrow(
      ValidationError,
    );
    await expect(
      sanitizeWebhookUrl("https://169.254.169.254/latest"),
    ).rejects.toThrow(ValidationError);
    await expect(
      sanitizeWebhookUrl("https://internal.example.com/hook"),
    ).rejects.toThrow(ValidationError);
    await expect(
      sanitizeWebhookUrl("https://hooks.example.com/fastfix"),
    ).resolves.toContain("https://hooks.example.com/fastfix");
  });

  it("rejects invalid intervals", async () => {
    await expect(
      createUserSchedule("user-a", {
        url: "https://example.com",
        intervalMinutes: 15,
      }),
    ).rejects.toThrow(/Interval must be/);
  });

  it("runs a schedule without AI or cookies and alerts on first success", async () => {
    analysisOrchestrator.analyzeWebsite.mockResolvedValue({
      accessibility: { score: 88, issues: [{ id: "a" }] },
      performance: { score: 70 },
    });
    const row = await createSchedule("user-a", {
      url: "https://example.com",
      webhookUrl: "https://hooks.example.com/fastfix",
      intervalMinutes: 1440,
    });

    await runSchedule(row);

    expect(analysisOrchestrator.analyzeWebsite).toHaveBeenCalledWith({
      url: "https://example.com",
      includeAI: false,
      includeAxe: true,
      includePa11y: true,
      includeKeyboard: true,
      axeOptions: null,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://hooks.example.com/fastfix",
      expect.objectContaining({ method: "POST" }),
    );
    const payload = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(payload.event).toBe("schedule-complete");
    expect(payload.session).toBeUndefined();
  });

  it("runs only the calling user's due jobs when scoped", async () => {
    analysisOrchestrator.analyzeWebsite.mockResolvedValue({
      accessibility: { score: 90, issues: [] },
      performance: { score: 80 },
    });
    await createSchedule("user-a", {
      url: "https://a.example",
      intervalMinutes: 60,
      nextRunAt: new Date(Date.now() - 1000).toISOString(),
    });
    await createSchedule("user-b", {
      url: "https://b.example",
      intervalMinutes: 60,
      nextRunAt: new Date(Date.now() - 1000).toISOString(),
    });

    const result = await runDueSchedules("user-a");
    expect(result.ran).toBe(1);
    expect(analysisOrchestrator.analyzeWebsite).toHaveBeenCalledTimes(1);
    expect(analysisOrchestrator.analyzeWebsite).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://a.example" }),
    );
  });
});
