import { Router } from "express";
import { postPayment } from "../controllers/paymentsController.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();
router.post("/", requireObjectBody, postPayment);
export default router;
