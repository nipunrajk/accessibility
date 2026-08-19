import { Router } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import {
  createUserScheduleHandler,
  deleteUserScheduleHandler,
  listUserSchedules,
  tickSchedules,
  updateUserScheduleHandler,
} from "../controllers/scheduleController.js";

const router = Router();

router.get("/", asyncHandler(listUserSchedules));
router.post("/", asyncHandler(createUserScheduleHandler));
router.post("/tick", asyncHandler(tickSchedules));
router.patch("/:id", asyncHandler(updateUserScheduleHandler));
router.delete("/:id", asyncHandler(deleteUserScheduleHandler));

export default router;
