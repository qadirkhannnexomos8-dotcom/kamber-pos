import { Router } from "express";
import { postAlertAction } from "../controllers/alertsController.js";
import { requireOwner, requireOwnerPin } from "../middleware/requestContext.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();
router.post("/:id/approve", requireObjectBody, requireOwner, requireOwnerPin, postAlertAction);
router.post("/:id/ask-staff", requireObjectBody, requireOwner, requireOwnerPin, postAlertAction);
export default router;
