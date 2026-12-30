import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { CostOutActor, CostOutUseCase } from '../../usecases/cost/CostOutUseCase.js';
import { hasPermission } from '../middlewares/AuthMiddleware.js';
import { validateCostOutFile, validateCostOutInput, validateCostOutPayment, validateCostOutReject, validateCostOutStatus } from '../validation/costOut.js';

type AuthedRequest = Request & { user?: { tenantId?: string; userId?: string; role?: string } };

/** Konteks dari JWT; hak lihat semua proyek, ajukan, dan setujui dihitung dari permission di server. */
async function actorOf(req: AuthedRequest): Promise<CostOutActor> {
  const { tenantId, userId, role } = req.user ?? {};
  if (!tenantId || !userId || !role) throw new Error('Tenant context missing');
  const user = { role, userId, tenantId };
  const [seeAll, canCreate, canApprove] = await Promise.all([
    hasPermission(user, 'cost.projects.manage'),
    hasPermission(user, 'cost.out.create'),
    hasPermission(user, 'cost.out.approve'),
  ]);
  return { tenantId, userId, seeAll, canCreate, canApprove };
}

function handle(fn: (req: AuthedRequest, res: Response, actor: CostOutActor) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req as AuthedRequest, res, await actorOf(req as AuthedRequest));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}

const projectOf = (req: Request) => String(req.params.id);
const costOutOf = (req: Request) => String(req.params.costOutId);

/** Endpoint /api/cost/projects/:id/cost-out dan /api/cost/approvals — pengeluaran dan persetujuannya. */
export class CostOutController {
  constructor(private costOuts: CostOutUseCase) {}

  list = handle(async (req, res, actor) => {
    res.json(await this.costOuts.list(actor, projectOf(req), validateCostOutStatus(req.query.status)));
  });

  options = handle(async (req, res, actor) => {
    res.json(await this.costOuts.options(actor, projectOf(req)));
  });

  create = handle(async (req, res, actor) => {
    const input = validateCostOutInput(req.body);
    const nota = validateCostOutFile(req.file, 'nota');
    res.status(201).json(await this.costOuts.create(actor, projectOf(req), input, nota));
  });

  /** Catat tanpa pengajuan: field ajukan + accountId/categoryId, file nota dan paymentProof. */
  record = handle(async (req, res, actor) => {
    // Validasi pengajuan dan pembayaran masing-masing menolak field asing, jadi body dipisah dulu.
    const { accountId, categoryId, paymentDate, ...fields } = (req.body ?? {}) as Record<string, unknown>;
    const input = validateCostOutInput(fields);
    const payment = validateCostOutPayment({ accountId, categoryId, paymentDate });
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
    const nota = validateCostOutFile(files.nota?.[0], 'nota');
    const proof = validateCostOutFile(files.paymentProof?.[0], 'paymentProof');
    res.status(201).json(await this.costOuts.record(actor, projectOf(req), input, nota, proof, payment));
  });

  detail = handle(async (req, res, actor) => {
    res.json(await this.costOuts.detail(actor, projectOf(req), costOutOf(req)));
  });

  /** Nota boleh tidak dikirim saat ubah; nota lama tetap dipakai. */
  update = handle(async (req, res, actor) => {
    const input = validateCostOutInput(req.body);
    const nota = req.file ? validateCostOutFile(req.file, 'nota') : undefined;
    res.json(await this.costOuts.update(actor, projectOf(req), costOutOf(req), input, nota));
  });

  remove = handle(async (req, res, actor) => {
    res.json(await this.costOuts.remove(actor, projectOf(req), costOutOf(req)));
  });

  process = handle(async (req, res, actor) => {
    res.json(await this.costOuts.process(actor, projectOf(req), costOutOf(req)));
  });

  approve = handle(async (req, res, actor) => {
    const payment = validateCostOutPayment(req.body);
    const proof = validateCostOutFile(req.file, 'paymentProof');
    res.json(await this.costOuts.approve(actor, projectOf(req), costOutOf(req), proof, payment));
  });

  reject = handle(async (req, res, actor) => {
    res.json(await this.costOuts.reject(actor, projectOf(req), costOutOf(req), validateCostOutReject(req.body)));
  });

  approvals = handle(async (_req, res, actor) => {
    res.json(await this.costOuts.approvals(actor));
  });
}
