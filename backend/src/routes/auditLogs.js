import { Router } from "express";
import { getAuditLogs } from "../controllers/auditLogsController.js";
import { requireOwner, requireOwnerPin } from "../middleware/requestContext.js";

const router = Router();
const ownerOnly = [requireOwner, requireOwnerPin, getAuditLogs];
router.get("/", ...ownerOnly);
export default router;
