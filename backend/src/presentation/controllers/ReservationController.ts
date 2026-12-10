import type { Request, Response } from 'express';
import { parsePagination, parseSearch } from '../../infrastructure/utils/RequestValidation.js';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { ReservationUseCase } from '../../usecases/reservation/ReservationUseCase.js';
import type { CreateReservationDTO, UpdateReservationDTO } from '../dtos/ReservationDTO.js';
import {
  parseReservationPeriod,
  parseReservationStatus,
  parseReservationTextFilter,
  validateReservationCreate,
  validateReservationUpdate,
  validateReservationStatus,
} from '../validation/ReservationRequestValidation.js';

type AuthenticatedRequest = Request & {
  user?: { userId?: string; tenantId?: string; role?: string };
};

const authContext = (req: AuthenticatedRequest) => {
  const userId = req.user?.userId;
  const tenantId = req.user?.tenantId;
  const role = req.user?.role;
  if (!userId || !tenantId || !role) throw new Error('Tenant context missing');
  return { userId, tenantId, role };
};

export class ReservationController {
  constructor(private reservations: ReservationUseCase) {}

  list = async (req: Request, res: Response) => {
    try {
      const { tenantId } = authContext(req as AuthenticatedRequest);
      const query = req.query as Record<string, unknown>;
      const { page, limit } = parsePagination(query, 10);
      const data = await this.reservations.list(tenantId, {
        page,
        limit,
        search: parseSearch(query),
        project: parseReservationTextFilter(query.project, 'project'),
        cluster: parseReservationTextFilter(query.cluster, 'cluster'),
        block: parseReservationTextFilter(query.block, 'block'),
        status: parseReservationStatus(query.status),
        period: parseReservationPeriod(query.period),
      });
      res.json(data);
    } catch (error) {
      respondWithError(res, error);
    }
  };

  get = async (req: Request, res: Response) => {
    try {
      const { tenantId } = authContext(req as AuthenticatedRequest);
      res.json(await this.reservations.get(String(req.params.id), tenantId));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const payload = validateReservationCreate(req.body) as unknown as CreateReservationDTO;
      res.status(201).json(await this.reservations.create(payload, authContext(req as AuthenticatedRequest)));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  leadOptions = async (req: Request, res: Response) => {
    try {
      const query = req.query as Record<string, unknown>;
      const { page, limit } = parsePagination(query, 20);
      res.json(await this.reservations.leadOptions(authContext(req as AuthenticatedRequest), { page, limit, search: parseSearch(query) }));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  updateStatus = async (req: Request, res: Response) => {
    try {
      const { tenantId } = authContext(req as AuthenticatedRequest);
      const payload = validateReservationStatus(req.body) as { status: string };
      const status = parseReservationStatus(payload.status);
      if (!status) throw new Error('status is required');
      res.json(await this.reservations.updateStatus(String(req.params.id), tenantId, status));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const { tenantId } = authContext(req as AuthenticatedRequest);
      const payload = validateReservationUpdate(req.body) as UpdateReservationDTO;
      res.json(await this.reservations.update(String(req.params.id), tenantId, payload));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
