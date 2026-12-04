import type { Request, Response } from 'express';
import { respondWithError } from '../../infrastructure/utils/HttpErrorMapper.js';
import type { LeadStageActor, LeadStageTransitionUseCase } from '../../usecases/lead/LeadStageTransitionUseCase.js';
import { parseDealStageTransition } from '../validation/dealStageTransition.js';
import { parseLeadSurveyStageTransition } from '../validation/leadSurveyStageTransition.js';

function actorOf(req: Request): LeadStageActor {
  const user = (req as Request & { user?: Partial<LeadStageActor> }).user;
  if (!user?.tenantId || !user.userId) throw new Error('Tenant context missing');
  return { tenantId: user.tenantId, userId: user.userId, role: user.role };
}

export class LeadStageTransitionController {
  constructor(private transitions: LeadStageTransitionUseCase) {}

  transition = async (req: Request, res: Response) => {
    try {
      const files = Array.isArray(req.files) ? req.files : [];
      res.json(await this.transitions.transition(String(req.params.id), actorOf(req), parseDealStageTransition(req.body), files));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  transitionWithViewing = async (req: Request, res: Response) => {
    try {
      const files = Array.isArray(req.files) ? req.files : [];
      res.json(await this.transitions.transitionWithViewing(String(req.params.id), actorOf(req), parseLeadSurveyStageTransition(req.body), files));
    } catch (error) {
      respondWithError(res, error);
    }
  };

  getSurveyViewing = async (req: Request, res: Response) => {
    try {
      const surveyStageId = req.query.stageId;
      if (typeof surveyStageId !== 'string' || surveyStageId.length === 0 || surveyStageId.length > 36) {
        throw new Error('stageId is required');
      }
      res.json(await this.transitions.getSurveyViewing(String(req.params.id), actorOf(req), surveyStageId));
    } catch (error) {
      respondWithError(res, error);
    }
  };
}
