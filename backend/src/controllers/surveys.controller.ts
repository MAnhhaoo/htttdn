import type { Response } from 'express';
import { SurveysService } from '../services/surveys/surveys.service';
import type { AppRequest } from '../types/auth.types';
import type {
  CreateSurveyDto,
  ExtendSurveyDto,
  GetSurveyInboxQueryDto,
  GetSurveyResultsQueryDto,
  GetSurveysQueryDto,
  SubmitSurveyDto,
  SurveyStatusDto,
  UpdateSurveyDto,
} from '../validators/survey.validator';

export class SurveysController {
  constructor(private readonly surveysService: SurveysService) {}

  create = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.create(
      req.body as CreateSurveyDto,
      req.user!,
    );
    res.status(201).json(result);
  };

  getTemplates = (req: AppRequest, res: Response) => {
    const target =
      typeof req.query.target === 'string' ? req.query.target : undefined;
    res.status(200).json(this.surveysService.getTemplates(target));
  };

  listMine = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listMine(
      req.user!,
      req.validatedQuery as GetSurveysQueryDto,
    );
    res.status(200).json(result);
  };

  listAll = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listAll(
      req.validatedQuery as GetSurveysQueryDto,
    );
    res.status(200).json(result);
  };

  listInbox = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listInbox(
      req.user!,
      req.validatedQuery as GetSurveyInboxQueryDto,
    );
    res.status(200).json(result);
  };

  getInboxDetail = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getInboxDetail(
      String(req.params.responseId),
      req.user!,
    );
    res.status(200).json(result);
  };

  openResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.openResponse(
      String(req.params.responseId),
      req.user!,
    );
    res.status(200).json(result);
  };

  submitResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.submitResponse(
      String(req.params.responseId),
      req.user!,
      req.body as SubmitSurveyDto,
    );
    res.status(201).json(result);
  };

  skipResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.skipResponse(
      String(req.params.responseId),
      req.user!,
    );
    res.status(200).json(result);
  };

  listPendingForOrder = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.listPendingForOrder(
      String(req.params.orderId),
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  getManagementDetail = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getManagementDetail(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };

  getResults = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getResults(
      String(req.params.id),
      req.user!,
      req.validatedQuery as GetSurveyResultsQueryDto,
    );
    res.status(200).json(result);
  };

  getMyResponse = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.getMyResponse(
      String(req.params.id),
      String(req.params.orderId),
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  submit = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.submit(
      String(req.params.id),
      String(req.params.orderId),
      req.user!.userID,
      req.body as SubmitSurveyDto,
    );
    res.status(201).json(result);
  };

  skip = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.skip(
      String(req.params.id),
      String(req.params.orderId),
      req.user!.userID,
    );
    res.status(200).json(result);
  };

  extend = async (req: AppRequest, res: Response) => {
    const dto = req.body as ExtendSurveyDto;
    const result = await this.surveysService.extend(
      String(req.params.id),
      dto.endDate,
      req.user!,
    );
    res.status(200).json(result);
  };

  changeStatus = async (req: AppRequest, res: Response) => {
    const dto = req.body as SurveyStatusDto;
    const result = await this.surveysService.changeStatus(
      String(req.params.id),
      dto.status,
      req.user!,
    );
    res.status(200).json(result);
  };

  update = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.update(
      String(req.params.id),
      req.body as UpdateSurveyDto,
      req.user!,
    );
    res.status(200).json(result);
  };

  remove = async (req: AppRequest, res: Response) => {
    const result = await this.surveysService.remove(
      String(req.params.id),
      req.user!,
    );
    res.status(200).json(result);
  };
}
