import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireModule } from '../../middleware/requireModule.middleware';
import { validate } from '../../middleware/validate.middleware';
import { SubscribeDto, UnsubscribeDto } from './push.dto';
import * as pushController from './push.controller';

// Web push. A personal device setting (like notification preferences), so no
// role or T6 permission: every signed-in user manages only their own devices.
const router = Router();

router.use(authenticate, setTenant);

// Readable without a tenant so the app can decide whether to offer push at all.
router.get('/public-key', pushController.getPublicKey);

router.use(requireTenant, requireModule('push_notifications'));
router.post('/subscribe', validate({ body: SubscribeDto }), pushController.subscribe);
router.delete('/subscribe', validate({ body: UnsubscribeDto }), pushController.unsubscribe);

export default router;
