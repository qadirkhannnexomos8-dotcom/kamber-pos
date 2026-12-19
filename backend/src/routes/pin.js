import { Router } from "express";
import { postVerifyOwnerPin } from "../controllers/authController.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();
router.post("/verify", requireObjectBody, postVerifyOwnerPin);

export default router;
