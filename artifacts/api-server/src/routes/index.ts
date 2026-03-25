import { Router, type IRouter } from "express";
import healthRouter from "./health";
import indicatorsRouter from "./indicators";
import ingestionRouter from "./ingestion";
import enforcementRouter from "./enforcement";
import safelistRouter from "./safelist";
import auditRouter from "./audit";
import dashboardRouter from "./dashboard";

const router: IRouter = Router();

router.use(healthRouter);
router.use(indicatorsRouter);
router.use(ingestionRouter);
router.use(enforcementRouter);
router.use(safelistRouter);
router.use(auditRouter);
router.use(dashboardRouter);

export default router;
