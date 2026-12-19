import { Router } from "express";
import { getCashClosings, postApproveCashClosing, postCashClosing } from "../controllers/cashClosingController.js";
import { requireOwner, requireOwnerPin } from "../middleware/requestContext.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();
router.get("/", getCashClosings);
router.post("/", requireObjectBody, postCashClosing);
router.post("/:id/approve", requireOwner, requireOwnerPin, postApproveCashClosing);
export default router;
