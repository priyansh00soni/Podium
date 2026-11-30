import { Router } from "express";
import { requireAdmin } from "./admin.middleware.js";
import {
    listContestsController,
    getContestDetailController,
    createContestController,
    updateContestController,
    deleteContestController,
    assignModeratorController,
    removeModeratorController,
    getStatsController
} from "./admin.controller.js";

const router = Router();

// All routes in this router require platform admin privileges
router.use(requireAdmin);

router.get("/contests", listContestsController);
router.post("/contests", createContestController);
router.get("/contests/:id", getContestDetailController);
router.patch("/contests/:id", updateContestController);
router.delete("/contests/:id", deleteContestController);

router.post("/contests/:id/moderators", assignModeratorController);
router.delete("/contests/:id/moderators/:userId", removeModeratorController);

router.get("/stats", getStatsController);

export default router;
