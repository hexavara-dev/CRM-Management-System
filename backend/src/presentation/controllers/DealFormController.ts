import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { DealFormUseCase } from '../../usecases/crm/DealFormUseCase.js';

type AuthenticatedRequest = Request & { user?: { userId?: string; tenantId?: string } };

function actorOf(req: Request) {
  const { userId, tenantId } = (req as AuthenticatedRequest).user ?? {};
  if (!userId || !tenantId) throw new Error('Tenant context missing');
  return { userId, tenantId };
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Form Tambah/Edit Deal berbasis template Deal company. */
export class DealFormController {
  constructor(private forms: DealFormUseCase) {}

  defaultForm = async (req: Request, res: Response) => {
    try {
      const actor = actorOf(req);
      res.json(await this.forms.defaultForm(actor.tenantId, actor.userId));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  dealForm = async (req: Request, res: Response) => {
    try {
      const actor = actorOf(req);
      const id = String(req.params.id ?? '');
      if (!UUID.test(id)) throw new Error('Invalid id');
      res.json(await this.forms.formForDeal(actor.tenantId, id, actor.userId));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
