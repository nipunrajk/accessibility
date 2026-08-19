import { describe, it, expect, beforeEach } from "vitest";
import {
  createSchedule,
  deleteSchedule,
  listDueSchedules,
  listSchedules,
  recordRun,
  updateSchedule,
  _resetScheduleStore,
} from "../../services/schedules/schedule.store.js";

describe("schedule.store", () => {
  beforeEach(() => {
    _resetScheduleStore();
  });

  it("scopes schedules to a user and never returns another user's rows", async () => {
    await createSchedule("user-a", {
      url: "https://a.example",
      name: "A",
      intervalMinutes: 1440,
    });
    await createSchedule("user-b", {
      url: "https://b.example",
      name: "B",
      intervalMinutes: 60,
    });

    const mine = await listSchedules("user-a");
    expect(mine).toHaveLength(1);
    expect(mine[0].url).toBe("https://a.example");
    expect(mine[0].userId).toBeUndefined();
  });

  it("rejects more than 20 schedules per user", async () => {
    for (let i = 0; i < 20; i += 1) {
      await createSchedule("user-a", {
        url: `https://example.com/${i}`,
        intervalMinutes: 1440,
      });
    }
    await expect(
      createSchedule("user-a", {
        url: "https://example.com/overflow",
        intervalMinutes: 1440,
      }),
    ).rejects.toThrow(/at most 20/);
  });

  it("lists due schedules and records the next run", async () => {
    const created = await createSchedule("user-a", {
      url: "https://example.com",
      intervalMinutes: 60,
      nextRunAt: new Date(Date.now() - 1000).toISOString(),
    });
    const due = await listDueSchedules();
    expect(due).toHaveLength(1);
    expect(due[0].id).toBe(created.id);

    await recordRun(created.id, {
      status: "ok",
      scores: { accessibility: 90, performance: 80 },
      issueCount: 2,
    });
    expect(await listDueSchedules()).toHaveLength(0);
    const [row] = await listSchedules("user-a");
    expect(row.lastStatus).toBe("ok");
    expect(row.lastScores.accessibility).toBe(90);
  });

  it("updates and deletes only the owning user", async () => {
    const created = await createSchedule("user-a", {
      url: "https://example.com",
      intervalMinutes: 1440,
    });
    expect(
      await updateSchedule("user-b", created.id, { name: "Nope" }),
    ).toBeNull();
    expect(await deleteSchedule("user-b", created.id)).toBe(false);

    const updated = await updateSchedule("user-a", created.id, {
      name: "Homepage",
      enabled: false,
    });
    expect(updated.name).toBe("Homepage");
    expect(updated.enabled).toBe(false);
    expect(await deleteSchedule("user-a", created.id)).toBe(true);
    expect(await listSchedules("user-a")).toEqual([]);
  });
});
