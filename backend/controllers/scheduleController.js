import {
  createUserSchedule,
  deleteSchedule,
  listSchedules,
  runDueSchedules,
  updateUserSchedule,
} from "../services/schedules/schedule.service.js";

function requireUser(req) {
  if (!req.user?.id) {
    const error = new Error("Authentication required");
    error.statusCode = 401;
    throw error;
  }
  return req.user.id;
}

export async function listUserSchedules(req, res) {
  const userId = requireUser(req);
  const schedules = await listSchedules(userId);
  res.json({ success: true, schedules });
}

export async function createUserScheduleHandler(req, res) {
  const userId = requireUser(req);
  const schedule = await createUserSchedule(userId, req.body || {});
  res.status(201).json({ success: true, schedule });
}

export async function updateUserScheduleHandler(req, res) {
  const userId = requireUser(req);
  const schedule = await updateUserSchedule(
    userId,
    req.params.id,
    req.body || {},
  );
  if (!schedule) {
    return res
      .status(404)
      .json({ success: false, error: "Schedule not found" });
  }
  res.json({ success: true, schedule });
}

export async function deleteUserScheduleHandler(req, res) {
  const userId = requireUser(req);
  const deleted = await deleteSchedule(userId, req.params.id);
  if (!deleted) {
    return res
      .status(404)
      .json({ success: false, error: "Schedule not found" });
  }
  res.json({ success: true });
}

export async function tickSchedules(req, res) {
  const secret = process.env.SCHEDULE_TICK_SECRET;
  const provided =
    req.get("x-schedule-secret") || req.body?.secret || req.query?.secret;
  if (secret && provided === secret) {
    const result = await runDueSchedules();
    return res.json({ success: true, ...result });
  }
  if (secret && provided && provided !== secret) {
    return res
      .status(401)
      .json({ success: false, error: "Invalid tick secret" });
  }
  const userId = requireUser(req);
  const result = await runDueSchedules(userId);
  res.json({ success: true, ...result });
}
