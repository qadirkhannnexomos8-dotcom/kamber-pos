import { Router } from "express";
import { postDemoReset } from "../controllers/demoController.js";
import { requireOwner, requireOwnerPin } from "../middleware/requestContext.js";

const router = Router();
function requireDemoResetEnabled(_request, response, next) {
  if (String(process.env.DEMO_RESET_ENABLED).toLowerCase() !== "true") {
    return response.status(403).json({ error: "Demo reset is disabled. Set DEMO_RESET_ENABLED=true to enable it." });
  }
  next();
}

router.post("/reset", requireDemoResetEnabled, requireOwner, requireOwnerPin, postDemoReset);
export default router;
