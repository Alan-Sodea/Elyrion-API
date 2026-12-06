import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as controller from './contacts.controller';
import { apiKeyAuth } from '../../middleware/auth.middleware';
import { validate, validateQuery } from '../../middleware/validate.middleware';
import {
  createContactSchema,
  updateContactSchema,
  listContactsQuerySchema,
} from './contacts.schema';

const router = Router();

router.use(apiKeyAuth);

// UUID validation on any /:id route
const validateUuidParam = (req: Request, res: Response, next: NextFunction): void => {
  const parsed = z.string().uuid().safeParse(req.params.id);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid contact id (must be a UUID)' });
    return;
  }
  next();
};
router.use('/:id', validateUuidParam);

router.post('/', validate(createContactSchema), controller.createContactHandler);
router.get('/', validateQuery(listContactsQuerySchema), controller.getAllContactsHandler);
router.get('/:id', controller.getContactHandler);
router.patch('/:id/restore', controller.restoreContactHandler);
router.patch('/:id', validate(updateContactSchema), controller.updateContactHandler);
router.delete('/:id', controller.deleteContactHandler);

export default router;