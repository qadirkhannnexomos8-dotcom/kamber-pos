import { Router } from "express";
import { getCustomerLedger, getCustomers } from "../controllers/customersController.js";

const router = Router();
router.get("/", getCustomers);
router.get("/:id/ledger", getCustomerLedger);
export default router;
