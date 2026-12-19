import { Router } from "express";
import { getProducts, patchProductRate } from "../controllers/productsController.js";
import { requireOwner, requireOwnerPin } from "../middleware/requestContext.js";
import { requireObjectBody } from "../middleware/validation.js";

const router = Router();
router.get("/", getProducts);
router.patch("/:id/rate", requireObjectBody, requireOwner, requireOwnerPin, patchProductRate);

export default router;
