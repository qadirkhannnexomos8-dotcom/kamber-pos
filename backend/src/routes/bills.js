import { Router } from "express";
import { getBills, postBill, postVoidBill, rejectBillMutation } from "../controllers/billsController.js";
import { requireOwner, requireOwnerPin } from "../middleware/requestContext.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();

router.get("/", getBills);
router.post("/", requireObjectBody, postBill);
router.post("/:id/void", requireObjectBody, requireOwner, requireOwnerPin, postVoidBill);
router.route("/:id").put(rejectBillMutation).patch(rejectBillMutation).delete(rejectBillMutation);

export default router;
