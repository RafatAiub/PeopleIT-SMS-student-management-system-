import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware';
import { VerifyTokenParamDto } from './admitCard.dto';
import * as c from './admitCard.controller';

// =============================================================================
// Public admit card verification — mounted at /api/v1/admit-cards BEFORE the
// authenticated admitCardsRouter (same pattern as idcard.public.routes.ts).
// GET /verify/:token
//
// Deliberately PUBLIC (no authenticate/setTenant/module gate): an invigilator
// scanning the QR on a printed card must see whether it is genuine without
// logging in. The global anonymous rate limit (100/min per IP, rateLimits.ts)
// applies like every other /api/v1 route. verifyAdmitCard() returns only the
// school, the student's name/photo/class/roll, the exam and a status.
// =============================================================================

const router = Router();

router.get('/verify/:token', validate({ params: VerifyTokenParamDto }), c.verifyAdmitCard);

export default router;
