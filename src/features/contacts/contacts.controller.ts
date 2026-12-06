import { Request, Response, NextFunction } from 'express';
import * as contactService from './contacts.service';
import type { ListContactsQuery } from './contacts.schema';

export const createContactHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const contact = await contactService.createContact(req.body);
    res.status(201).json({ data: contact });
  } catch (error) {
    next(error);
  }
};

export const getAllContactsHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page, limit, status, type, search } = req.query as unknown as ListContactsQuery;
    const result = await contactService.getAllContacts(page, limit, { status, type, search });
    res.json({
      data: result.data,
      meta: { page, limit, total: result.count, filters: { status, type, search } },
    });
  } catch (error) {
    next(error);
  }
};

export const getContactHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const contact = await contactService.getContactById(req.params.id);
    if (!contact) {
      res.status(404).json({ error: 'Contact not found' });
      return;
    }
    res.json({ data: contact });
  } catch (error) {
    next(error);
  }
};

export const updateContactHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const contact = await contactService.updateContact(req.params.id, req.body);
    if (!contact) {
      res.status(404).json({ error: 'Contact not found' });
      return;
    }
    res.json({ data: contact });
  } catch (error) {
    next(error);
  }
};

export const deleteContactHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const contact = await contactService.deleteContact(req.params.id);
    if (!contact) {
      res.status(404).json({ error: 'Contact not found' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const restoreContactHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const contact = await contactService.restoreContact(req.params.id);
    if (!contact) {
      res.status(404).json({ error: 'Contact not found or not deleted' });
      return;
    }
    res.json({ data: contact });
  } catch (error) {
    next(error);
  }
};