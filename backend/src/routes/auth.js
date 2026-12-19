import { Router } from "express";
import { postChangeOwnerPin, postRevokeOwnerPin, postVerifyOwnerPin } from "../controllers/authController.js";
import { requireOwner } from "../middleware/requestContext.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();
router.post("/owner-pin/verify", requireObjectBody, postVerifyOwnerPin);
router.post("/verify-pin", requireObjectBody, postVerifyOwnerPin);
router.post("/owner-pin/change", requireObjectBody, requireOwner, postChangeOwnerPin);
router.post("/owner-pin/revoke", requireObjectBody, postRevokeOwnerPin);
export default router;
