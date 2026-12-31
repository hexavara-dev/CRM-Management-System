import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { prisma } from './infrastructure/database/prisma.js';
import { PrismaGenericRepository } from './infrastructure/repositories/PrismaGenericRepository.js';
import { GenericUseCases } from './usecases/GenericUseCases.js';
import { GenericController } from './presentation/controllers/GenericController.js';
import { LeadController } from './presentation/controllers/LeadController.js';
import { LeadUseCases } from './usecases/lead/LeadUseCases.js';
import { LeadArchiveController } from './presentation/controllers/LeadArchiveController.js';
import { LeadArchiveUseCase } from './usecases/lead/LeadArchiveUseCase.js';
import { DealController } from './presentation/controllers/DealController.js';
import { DealUseCases } from './usecases/deal/DealUseCases.js';
import { CreateDealUseCase } from './usecases/deal/CreateDealUseCase.js';
import { MAX_DEAL_DOCUMENTS } from './usecases/deal/dealDocuments.js';
import { CreateDealController } from './presentation/controllers/CreateDealController.js';
import { AuthController } from './presentation/controllers/AuthController.js';
import { AuthUseCases } from './usecases/auth/AuthUseCases.js';
import { authMiddleware, requireManagedCompany, requirePermission, requirePipelinePermission, requireRole, requireSuperAdmin } from './presentation/middlewares/AuthMiddleware.js';
import { requestLogMiddleware } from './presentation/middlewares/RequestLogMiddleware.js';
import { uploadTenantAccessMiddleware } from './presentation/middlewares/UploadAccessMiddleware.js';
import { StatisticsUseCases } from './usecases/statistics/StatisticsUseCases.js';
import { StatisticsController } from './presentation/controllers/StatisticsController.js';
import multer from 'multer';
import { UploadUseCases } from './usecases/upload/UploadUseCases.js';
import { UploadController } from './presentation/controllers/UploadController.js';
import type { Attachment, Prisma } from '@prisma/client';

import { TaskUseCases } from './usecases/task/TaskUseCases.js';
import { TaskController } from './presentation/controllers/TaskController.js';
import { NoteUseCases } from './usecases/note/NoteUseCases.js';
import { NoteController } from './presentation/controllers/NoteController.js';
import { ViewingUseCase } from './usecases/viewing/ViewingUseCase.js';
import { ViewingController } from './presentation/controllers/ViewingController.js';
import { StatusUseCase } from './usecases/status/StatusUseCase.js';
import { StatusController } from './presentation/controllers/StatusController.js';
import { StageUseCase } from './usecases/stage/StageUseCase.js';
import { StageController } from './presentation/controllers/StageController.js';
import { respondWithError } from './infrastructure/utils/HttpErrorMapper.js';
import { ProductCategoryUseCase } from './usecases/product/ProductCategoryUseCase.js';
import { ProductUseCase } from './usecases/product/ProductUseCase.js';
import { CharacteristicUseCase } from './usecases/product/CharacteristicUseCase.js';
import { ProductMediaUseCase } from './usecases/product/ProductMediaUseCase.js';
import { ProductUnitUseCase } from './usecases/product/ProductUnitUseCase.js';
import { AttributeUseCase } from './usecases/product/AttributeUseCase.js';
import { ProjectFacilityUseCase } from './usecases/product/ProjectFacilityUseCase.js';
import { ProjectFacilityController } from './presentation/controllers/ProjectFacilityController.js';
import { CostMasterController } from './presentation/controllers/CostMasterController.js';
import { CostMasterUseCase } from './usecases/cost/CostMasterUseCase.js';
import { FinanceAccountController } from './presentation/controllers/FinanceAccountController.js';
import { FinanceAccountUseCase } from './usecases/finance/FinanceAccountUseCase.js';
import { FinanceExpenseCategoryController } from './presentation/controllers/FinanceExpenseCategoryController.js';
import { FinanceExpenseCategoryUseCase } from './usecases/finance/FinanceExpenseCategoryUseCase.js';
import { FinanceTransactionController } from './presentation/controllers/FinanceTransactionController.js';
import { FinanceTransactionUseCase } from './usecases/finance/FinanceTransactionUseCase.js';
import { FinanceLedgerController } from './presentation/controllers/FinanceLedgerController.js';
import { FinanceLedgerUseCase } from './usecases/finance/FinanceLedgerUseCase.js';
import { FinanceCashBankReportController } from './presentation/controllers/FinanceCashBankReportController.js';
import { FinanceCashBankReportUseCase } from './usecases/finance/FinanceCashBankReportUseCase.js';
import { FinanceProfitLossReportController } from './presentation/controllers/FinanceProfitLossReportController.js';
import { FinanceProfitLossReportUseCase } from './usecases/finance/FinanceProfitLossReportUseCase.js';
import { FinanceOptionsController } from './presentation/controllers/FinanceOptionsController.js';
import { FinanceOptionsUseCase } from './usecases/finance/FinanceOptionsUseCase.js';
import { MAX_FINANCE_ATTACHMENTS } from './presentation/validation/financeTransaction.js';
import { CostProjectController } from './presentation/controllers/CostProjectController.js';
import { CostProjectUseCase } from './usecases/cost/CostProjectUseCase.js';
import { CostWbsController } from './presentation/controllers/CostWbsController.js';
import { CostScheduleController } from './presentation/controllers/CostScheduleController.js';
import { CostScheduleUseCase } from './usecases/cost/CostScheduleUseCase.js';
import { CostWbsUseCase } from './usecases/cost/CostWbsUseCase.js';
import { CostAddendumController } from './presentation/controllers/CostAddendumController.js';
import { CostTerminController } from './presentation/controllers/CostTerminController.js';
import { CostAddendumUseCase } from './usecases/cost/CostAddendumUseCase.js';
import { CostTerminUseCase } from './usecases/cost/CostTerminUseCase.js';
import { CostDashboardController } from './presentation/controllers/CostDashboardController.js';
import { CostDashboardUseCase } from './usecases/cost/CostDashboardUseCase.js';
import { CostInController } from './presentation/controllers/CostInController.js';
import { CostInUseCase } from './usecases/cost/CostInUseCase.js';
import { CostOutController } from './presentation/controllers/CostOutController.js';
import { CostOutUseCase } from './usecases/cost/CostOutUseCase.js';
import { CostProgressController } from './presentation/controllers/CostProgressController.js';
import { CostProgressUseCase } from './usecases/cost/CostProgressUseCase.js';
import { CostReportController } from './presentation/controllers/CostReportController.js';
import { CostReportUseCase } from './usecases/cost/CostReportUseCase.js';
import { ProductController } from './presentation/controllers/ProductController.js';
import { ReservationController } from './presentation/controllers/ReservationController.js';
import { ReservationUseCase } from './usecases/reservation/ReservationUseCase.js';
import { UnitPriceUseCase } from './usecases/pricing/UnitPriceUseCase.js';
import { UnitPriceController } from './presentation/controllers/UnitPriceController.js';
import { LeadLabelUseCase } from './usecases/crm/LeadLabelUseCase.js';
import { LeadLabelController } from './presentation/controllers/LeadLabelController.js';
import { LeadSourceUseCase } from './usecases/crm/LeadSourceUseCase.js';
import { LeadSourceController } from './presentation/controllers/LeadSourceController.js';
import { LeadActivityTypeUseCase } from './usecases/crm/LeadActivityTypeUseCase.js';
import { LeadActivityTypeController } from './presentation/controllers/LeadActivityTypeController.js';
import { LeadArchiveCategoryUseCase } from './usecases/crm/LeadArchiveCategoryUseCase.js';
import { LeadArchiveCategoryController } from './presentation/controllers/LeadArchiveCategoryController.js';
import { LeadCampaignUseCase } from './usecases/crm/LeadCampaignUseCase.js';
import { LeadCampaignController } from './presentation/controllers/LeadCampaignController.js';
import { LeadFormSubmissionUseCase } from './usecases/crm/LeadFormSubmissionUseCase.js';
import { LeadFormSubmissionController } from './presentation/controllers/LeadFormSubmissionController.js';
import { DealFormUseCase } from './usecases/crm/DealFormUseCase.js';
import { DealFormController } from './presentation/controllers/DealFormController.js';
import { PipelineStageUseCase } from './usecases/crm/PipelineStageUseCase.js';
import { PipelineStageController } from './presentation/controllers/PipelineStageController.js';
import { LeadFormTemplateUseCase } from './usecases/crm/LeadFormTemplateUseCase.js';
import { LeadFormTemplateController } from './presentation/controllers/LeadFormTemplateController.js';
import { AvailabilityUseCase } from './usecases/availability/AvailabilityUseCase.js';
import { AvailabilityController } from './presentation/controllers/AvailabilityController.js';
import { DealDetailUseCase } from './usecases/deal/DealDetailUseCase.js';
import { DealDetailController } from './presentation/controllers/DealDetailController.js';
import { DealStageTransitionUseCase } from './usecases/deal/DealStageTransitionUseCase.js';
import { DealStageTransitionController } from './presentation/controllers/DealStageTransitionController.js';
import { LeadStageTransitionUseCase } from './usecases/lead/LeadStageTransitionUseCase.js';
import { LeadStageTransitionController } from './presentation/controllers/LeadStageTransitionController.js';
import { CustomerProfileUseCase } from './usecases/customer/CustomerProfileUseCase.js';
import { CustomerProfileController } from './presentation/controllers/CustomerProfileController.js';
import { FinancingBankUseCase } from './usecases/deal/FinancingBankUseCase.js';
import { FinancingBankController } from './presentation/controllers/FinancingBankController.js';
import { SuperAdminController } from './presentation/controllers/SuperAdminController.js';
import { BusinessCategoryController } from './presentation/controllers/BusinessCategoryController.js';
import { SuperAdminUseCase } from './usecases/admin/SuperAdminUseCase.js';
import { BusinessCategoryUseCase } from './usecases/admin/BusinessCategoryUseCase.js';
import { AccessControlController } from './presentation/controllers/AccessControlController.js';
import { AccessControlUseCase } from './usecases/access-control/AccessControlUseCase.js';
import { RoleManagementController } from './presentation/controllers/RoleManagementController.js';
import { RoleManagementUseCase } from './usecases/role-management/RoleManagementUseCase.js';

// Prisma returns BigInt for price columns; JSON.stringify cannot serialize it.
// Prices stay below Number.MAX_SAFE_INTEGER (enforced by request validation).
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

const app = express();
app.use(requestLogMiddleware);
// Proyek besar (sampai 5000 unit) mengirim struktur unit jauh di atas bawaan 100 KB.
const MAX_PROJECT_PAYLOAD_BYTES = 2 * 1024 * 1024;
app.use(express.json({ limit: MAX_PROJECT_PAYLOAD_BYTES }));
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3001')
  .split(',')
  .map((origin) => origin.trim());
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(
  '/uploads',
  authMiddleware,
  uploadTenantAccessMiddleware,
  express.static('uploads', {
    dotfiles: 'deny',
    index: false,
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // Only raster images and PDFs (presentasi project) may render inline; everything else (e.g. stray .html) is forced to download.
      if (!/\.(jpe?g|png|webp|pdf)$/i.test(filePath)) res.setHeader('Content-Disposition', 'attachment');
    },
  })
);

// Specialized Upload Setup
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, fieldSize: MAX_PROJECT_PAYLOAD_BYTES },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];
    if (!allowed.includes(file.mimetype)) {
      callback(new Error('Unsupported file type'));
      return;
    }
    callback(null, true);
  },
});
const customerDelegate = (prisma as any).customer;
const customerRepoForUpload = new PrismaGenericRepository<any, any>(customerDelegate, 'customer');
const attachmentDelegate = (prisma as any).attachment;
const attachmentRepo = new PrismaGenericRepository<Attachment, Prisma.AttachmentDelegate>(
  attachmentDelegate,
  'attachment'
);
const uploadUseCases = new UploadUseCases(
  customerRepoForUpload,
  attachmentRepo,
  new PrismaGenericRepository((prisma as any).lead, 'lead'),
  new PrismaGenericRepository((prisma as any).lead, 'lead'),
  undefined,
  new PrismaGenericRepository((prisma as any).leadActivity, 'leadActivity'),
  new PrismaGenericRepository((prisma as any).dealActivity, 'dealActivity')
);
const uploadController = new UploadController(uploadUseCases);

app.post('/api/customer/:id/upload', authMiddleware, upload.single('document'), (req, res) =>
  uploadController.uploadCustomerDocument(req, res)
);
app.post('/api/lead/:id/upload', authMiddleware, requirePermission('leads.update'), upload.single('document'), (req, res) =>
  uploadController.uploadAttachment(req, res, 'lead')
);
app.post('/api/deal/:id/upload', authMiddleware, requirePermission('deals.update'), upload.single('document'), (req, res) =>
  uploadController.uploadAttachment(req, res, 'deal')
);
app.delete('/api/attachment/:id', authMiddleware, requirePermission('leads.update'), (req, res) =>
  uploadController.deleteAttachment(req, res)
);

// List of standard Prisma models from schema defined internally
const models = [
  'company',
  'user',
  'invite',
  'stage',
  'status',
  'source',
  'organization',
  'customer',
  'lead',
  'leadItem',
  'leadActivity',
  'dealActivity',
  'note',
  'task',
  'callLog',
  'itemCategory',
  'item',
  'location',
  'inventorySlot',
  'gridConfig',
  'entry',
  'operation',
  'record',
  'viewing',
  'attachment',
  'auditLog',
];

// Pre-instantiate repositories to handle cross-dependencies
const repositories: Record<string, PrismaGenericRepository<any>> = {};
const SETTINGS_MODELS = ['stage', 'status', 'source', 'location'];

models.forEach((modelName) => {
  const delegate = (prisma as any)[modelName];
  if (delegate) {
    repositories[modelName] = new PrismaGenericRepository(delegate, modelName);
  }
});

const requireRepository = (modelName: string): PrismaGenericRepository<any> => {
  const repository = repositories[modelName];
  if (!repository) {
    throw new Error(`Repository not found for model: ${modelName}`);
  }
  return repository;
};

// Specialized Auth Setup
const authUseCases = new AuthUseCases(
  requireRepository('user'),
  requireRepository('invite'),
  requireRepository('company'),
  requireRepository('status'),
  prisma
);
const authController = new AuthController(authUseCases);

app.post('/api/auth/login', (req, res) => authController.login(req, res));
app.post('/api/auth/logout', (req, res) => authController.logout(req, res));
app.post('/api/auth/register', authMiddleware, requirePermission('users.create'), (req, res) => authController.register(req, res));
app.post('/api/auth/onboard', (req, res) => authController.onboard(req, res));
app.get('/api/auth/me', authMiddleware, (req, res) => authController.getMe(req, res));
app.put('/api/auth/me/password', authMiddleware, (req, res) => authController.changeOwnPassword(req, res));
app.put('/api/auth/update-account', authMiddleware, requirePermission('users.update'), (req, res) =>
  authController.updateAccount(req, res)
);
app.get('/api/user', authMiddleware, (req, res) => authController.getUsers(req, res));
app.delete('/api/user/:id', authMiddleware, requirePermission('users.delete'), (req, res) => authController.deleteUser(req, res));

// Specialized Statistics Setup
const statisticsUseCases = new StatisticsUseCases(prisma as any);
const statisticsController = new StatisticsController(statisticsUseCases);
app.get('/api/statistics', authMiddleware, requirePermission('dashboard.view'), (req, res) =>
  statisticsController.getStatistics(req, res)
);

// Tambah Deal dari Lead yang ada. Didaftarkan sebelum CRUD generik agar rutenya menang.
const createDeal = new CreateDealController(new CreateDealUseCase(prisma));
const dealDocumentUploads = upload.array('documents', MAX_DEAL_DOCUMENTS);
app.get('/api/lead/deal-options', authMiddleware, requirePermission('leads.view'), createDeal.leadOptions);
app.post('/api/deal/from-lead-form', authMiddleware, requirePermission('deals.create'), dealDocumentUploads, createDeal.createFromLeadForm);
app.post('/api/deal', authMiddleware, requirePermission('deals.create'), dealDocumentUploads, createDeal.create);
const dealStageTransition = new DealStageTransitionController(new DealStageTransitionUseCase(prisma));
app.post('/api/deal/:id/set-stage', authMiddleware, requirePermission('deals.update'), dealDocumentUploads, dealStageTransition.transition);
const leadStageTransition = new LeadStageTransitionController(new LeadStageTransitionUseCase(prisma));
app.get('/api/lead/:id/survey-viewing', authMiddleware, leadStageTransition.getSurveyViewing);
app.post('/api/lead/:id/transition-stage-with-viewing', authMiddleware, requirePermission('leads.update'), dealDocumentUploads, leadStageTransition.transitionWithViewing);
app.post('/api/lead/:id/transition-stage', authMiddleware, requirePermission('leads.update'), dealDocumentUploads, leadStageTransition.transition);

// Archive routes are explicit: archive state is not generic Lead CRUD.
const leadArchiveController = new LeadArchiveController(new LeadArchiveUseCase(prisma));
app.get('/api/leads/archive', authMiddleware, requirePermission('leads.archive.view'), leadArchiveController.list);
app.post('/api/leads/:id/archive', authMiddleware, requirePermission('leads.delete'), leadArchiveController.archiveLead);
app.post('/api/leads/:id/reactivate', authMiddleware, requirePermission('leads.archive.manage'), leadArchiveController.reactivate);
app.patch('/api/leads/:id/archive-category', authMiddleware, requirePermission('leads.archive.manage'), leadArchiveController.changeCategory);
app.delete('/api/leads/:id/permanent', authMiddleware, requirePermission('leads.delete'), leadArchiveController.permanentDelete);
app.post('/api/leads/archive/bulk-reactivate', authMiddleware, requirePermission('leads.archive.manage'), leadArchiveController.bulkReactivate);
app.patch('/api/leads/archive/bulk-category', authMiddleware, requirePermission('leads.archive.manage'), leadArchiveController.bulkChangeCategory);
app.post('/api/leads/archive/bulk-permanent-delete', authMiddleware, requirePermission('leads.delete'), leadArchiveController.bulkPermanentDelete);

// Setup dynamic routes
const modelIncludes: Record<string, any> = {
  customer: { organization: true },
  organization: {},
  lead: {
    customer: { include: { organization: true } },
    status: true,
    stage: true,
    source: true,
    attachments: true,
  },
  viewing: {
    source: true,
    status: true,
    location: true,
    actor: { select: { id: true, name: true, email: true } },
  },
  task: {
    assignedUser: {
      select: { id: true, tenantId: true, email: true, name: true, role: true, createdAt: true },
    },
    leadActivity: true,
    dealActivity: true,
  },
};

const dealCrudController = new DealController(
  new DealUseCases(
    requireRepository('lead'),
    requireRepository('dealActivity'),
    requireRepository('lead'),
    requireRepository('user'),
    requireRepository('stage'),
    requireRepository('status'),
    prisma,
  ),
);
app.get('/api/deal', authMiddleware, requirePermission('deals.view'), (req, res) => dealCrudController.getAll(req, res));
app.get('/api/deal/:id', authMiddleware, requirePermission('deals.view'), (req, res) => dealCrudController.getById(req, res));
app.put('/api/deal/:id', authMiddleware, requirePermission('deals.update'), (req, res) => dealCrudController.update(req, res));
// Hapus permanen Deal hanya untuk owner yang juga memegang deals.update.
app.delete('/api/deal/:id', authMiddleware, requireRole('owner'), requirePermission('deals.update'), (req, res) => dealCrudController.delete(req, res));

models.forEach((modelName) => {
  // These models require dedicated authorization rules and must never receive generic CRUD routes.
  if (['company', 'user', 'auditLog'].includes(modelName)) return;
  const repo = repositories[modelName];
  if (!repo) return;

  let controller: any;
  const routeName = modelName.toLowerCase();
  const include = modelIncludes[modelName] || undefined;

  if (modelName === 'lead') {
    const useCases = new LeadUseCases(
      repo,
      repo,
      requireRepository('leadActivity'),
      requireRepository('status'),
      requireRepository('stage'),
      requireRepository('customer'),
      requireRepository('auditLog'),
      prisma
    );
    controller = new LeadController(useCases);
    app.post(`/api/${routeName}/:id/set-status`, authMiddleware, requirePermission('leads.update'), (req, res) =>
      controller.setStatus(req, res)
    );
    app.post(`/api/${routeName}/:id/set-stage`, authMiddleware, requirePermission('leads.update'), (req, res) =>
      controller.setStage(req, res)
    );
  } else if (modelName === 'task') {
    const useCases = new TaskUseCases(repo, prisma);
    controller = new TaskController(useCases);
  } else if (modelName === 'note') {
    const useCases = new NoteUseCases(repo, prisma);
    controller = new NoteController(useCases);
  } else if (modelName === 'stage') {
    const useCases = new StageUseCase(repo, prisma);
    controller = new StageController(useCases);
    app.put(`/api/${routeName}/reorder`, authMiddleware, requirePermission('settings.manage'), (req, res) => controller.reorder(req, res));
  } else if (modelName === 'status') {
    const useCases = new StatusUseCase(repo, prisma);
    controller = new StatusController(useCases);
  } else if (modelName === 'viewing') {
    const useCases = new ViewingUseCase(
      repo,
      requireRepository('status'),
      requireRepository('attachment'),
      prisma
    );
    controller = new ViewingController(useCases);
    app.post(
      `/api/${routeName}/:id/upload-evidence`,
      authMiddleware,
      requirePermission('viewings.manage'),
      upload.single('evidence'),
      (req, res) => controller.uploadEvidence(req, res)
    );
    app.post(`/api/${routeName}/:id/fail`, authMiddleware, requirePermission('viewings.manage'), (req, res) => controller.fail(req, res));
  } else {
    const useCases = new GenericUseCases(repo, prisma);
    controller = new GenericController(useCases, include);
  }

  // Data konfigurasi CRM hanya boleh diubah oleh pemegang settings.manage; semua user tetap boleh membaca.
  // Visit Schedule punya permission sendiri (viewings.view/manage).
  const settingsPermission = SETTINGS_MODELS.includes(modelName)
    ? requirePermission('settings.manage')
    : modelName === 'viewing'
      ? requirePermission('viewings.manage')
      : undefined;
  const createPermission = modelName === 'lead' ? requirePermission('leads.create') : settingsPermission;
  const viewPermission =
    modelName === 'lead' ? requirePermission('leads.view') : modelName === 'viewing' ? requirePermission('viewings.view') : undefined;
  const updatePermission = modelName === 'lead' ? requirePermission('leads.update') : settingsPermission;
  const deletePermission = modelName === 'lead' ? requirePermission('leads.delete') : settingsPermission;
  app.post(`/api/${routeName}`, authMiddleware, ...(createPermission ? [createPermission] : []), (req, res) => controller.create(req, res));
  app.get(`/api/${routeName}`, authMiddleware, ...(viewPermission ? [viewPermission] : []), (req, res) => controller.getAll(req, res));
  if (typeof (controller as any).getMe === 'function') {
    app.get(`/api/${routeName}/me`, authMiddleware, (req, res) =>
      (controller as any).getMe(req, res)
    );
  }
  app.get(`/api/${routeName}/:id`, authMiddleware, ...(viewPermission ? [viewPermission] : []), (req, res) => controller.getById(req, res));
  app.put(`/api/${routeName}/:id`, authMiddleware, ...(updatePermission ? [updatePermission] : []), (req, res) => controller.update(req, res));
  app.delete(`/api/${routeName}/:id`, authMiddleware, ...(deletePermission ? [deletePermission] : []), (req, res) => controller.delete(req, res));
});

// Detail Deal domain. Pipeline stages stay configurable and are read through the
// existing stage/pipeline endpoints; these routes only own transaction, history,
// customer profile, and verified Lost Deal workflows.
const dealDetail = new DealDetailController(new DealDetailUseCase(prisma));
app.get('/api/deal/:id/history', authMiddleware, requirePermission('deals.view'), dealDetail.history);
app.get('/api/deal/:id/payments', authMiddleware, requirePermission('deals.view'), dealDetail.payments);
app.post('/api/deal/:id/payments', authMiddleware, requirePermission('deals.update'), dealDetail.createPayment);
app.put('/api/deal/:id/payments/:paymentId', authMiddleware, requirePermission('deals.update'), dealDetail.updatePayment);
app.delete('/api/deal/:id/payments/:paymentId', authMiddleware, requirePermission('deals.update'), dealDetail.deletePayment);
// Cek permission sebelum Multer agar file dari user tanpa akses tidak diproses.
app.post('/api/deal/:id/payments/:paymentId/evidence', authMiddleware, requirePermission('deals.update'), upload.single('evidence'), dealDetail.uploadPaymentEvidence);
app.get('/api/deal-lost-requests', authMiddleware, requirePermission('deals.lost.view'), dealDetail.listLostRequests);
app.get('/api/deal/:id/lost-requests', authMiddleware, requirePermission('deals.view'), dealDetail.lostRequests);
app.post('/api/deal/:id/lost-requests', authMiddleware, requirePermission('deals.update'), dealDetail.requestLost);
app.post('/api/deal/:id/lost-requests/:requestId/approve', authMiddleware, requirePermission('deals.approve'), dealDetail.approveLost);
app.post('/api/deal/:id/lost-requests/:requestId/reject', authMiddleware, requirePermission('deals.approve'), dealDetail.rejectLost);

const customerProfiles = new CustomerProfileController(new CustomerProfileUseCase(prisma));
app.get('/api/customers/:id/profile', authMiddleware, customerProfiles.get);

const financingBanks = new FinancingBankController(new FinancingBankUseCase(prisma));
app.get('/api/financing-banks', authMiddleware, financingBanks.list);
app.post('/api/financing-banks', authMiddleware, requirePermission('settings.manage'), financingBanks.create);
app.put('/api/financing-banks/:id', authMiddleware, requirePermission('settings.manage'), financingBanks.update);
app.delete('/api/financing-banks/:id', authMiddleware, requirePermission('settings.manage'), financingBanks.remove);

// Super admin: kelola company dan user lintas tenant. Tidak membuka data CRM company.
const superAdmin = new SuperAdminController(new SuperAdminUseCase(prisma));
const superAdminOnly = requireSuperAdmin;
app.get('/api/admin/companies', authMiddleware, superAdminOnly, superAdmin.listCompanies);
app.get('/api/admin/users', authMiddleware, superAdminOnly, superAdmin.listUsers);
app.post('/api/admin/companies', authMiddleware, superAdminOnly, superAdmin.createCompany);
app.get('/api/admin/companies/:companyId', authMiddleware, superAdminOnly, superAdmin.getCompany);
app.put('/api/admin/companies/:companyId', authMiddleware, superAdminOnly, superAdmin.updateCompany);
app.post('/api/admin/companies/:companyId/logo', authMiddleware, superAdminOnly, upload.single('logo'), superAdmin.setCompanyLogo);
app.delete('/api/admin/companies/:companyId/logo', authMiddleware, superAdminOnly, superAdmin.removeCompanyLogo);
app.post('/api/admin/companies/:companyId/users', authMiddleware, superAdminOnly, superAdmin.createUser);
app.put('/api/admin/companies/:companyId/users/:userId', authMiddleware, superAdminOnly, superAdmin.updateUser);
app.delete('/api/admin/companies/:companyId/users/:userId', authMiddleware, superAdminOnly, superAdmin.deleteUser);

// Kategori bisnis: company template per kategori, disalin ke company baru berkategori tersebut.
const businessCategories = new BusinessCategoryController(new BusinessCategoryUseCase(prisma));
app.get('/api/admin/business-categories', authMiddleware, superAdminOnly, businessCategories.list);
app.post('/api/admin/business-categories', authMiddleware, superAdminOnly, businessCategories.create);
app.put('/api/admin/business-categories/:id', authMiddleware, superAdminOnly, businessCategories.update);
app.delete('/api/admin/business-categories/:id', authMiddleware, superAdminOnly, businessCategories.remove);

// Access Control: owner mengatur permission khusus untuk user dalam company aktif.
const accessControl = new AccessControlController(new AccessControlUseCase(prisma));
const accessControlOwnerOnly = requireRole('owner');
app.get('/api/access-control/users', authMiddleware, accessControlOwnerOnly, requirePermission('access-control.view'), accessControl.listUsers);
app.get('/api/access-control/users/:userId', authMiddleware, accessControlOwnerOnly, requirePermission('access-control.view'), accessControl.getUserAccess);
app.put('/api/access-control/users/:userId', authMiddleware, accessControlOwnerOnly, requirePermission('access-control.manage'), accessControl.updateUserAccess);
app.delete('/api/access-control/users/:userId/overrides', authMiddleware, accessControlOwnerOnly, requirePermission('access-control.manage'), accessControl.resetUserAccess);

// Role Management: owner mengatur role dan permission dalam company aktif.
const roleManagement = new RoleManagementController(new RoleManagementUseCase(prisma));
const roleManagementOwnerOnly = requireRole('owner');
app.get('/api/roles/permissions', authMiddleware, roleManagementOwnerOnly, requirePermission('roles.view'), roleManagement.listPermissions);
app.get('/api/roles', authMiddleware, roleManagementOwnerOnly, requirePermission('roles.view'), roleManagement.listRoles);
app.post('/api/roles', authMiddleware, roleManagementOwnerOnly, requirePermission('roles.manage'), roleManagement.createRole);
app.put('/api/roles/:roleId', authMiddleware, roleManagementOwnerOnly, requirePermission('roles.manage'), roleManagement.updateRole);
app.delete('/api/roles/:roleId', authMiddleware, roleManagementOwnerOnly, requirePermission('roles.manage'), roleManagement.deleteRole);

// Super Admin mengatur role & akses user company mana pun tanpa membuka company tersebut.
const adminCompany = [authMiddleware, requireSuperAdmin, requireManagedCompany] as const;
app.get('/api/admin/companies/:companyId/roles', ...adminCompany, roleManagement.listRoles);
app.post('/api/admin/companies/:companyId/roles', ...adminCompany, roleManagement.createRole);
app.put('/api/admin/companies/:companyId/roles/:roleId', ...adminCompany, roleManagement.updateRole);
app.delete('/api/admin/companies/:companyId/roles/:roleId', ...adminCompany, roleManagement.deleteRole);
app.get('/api/admin/permissions', authMiddleware, requireSuperAdmin, roleManagement.listPermissions);
app.get('/api/admin/companies/:companyId/access-control/users', ...adminCompany, accessControl.listUsers);
app.get('/api/admin/companies/:companyId/access-control/users/:userId', ...adminCompany, accessControl.getUserAccess);
app.put('/api/admin/companies/:companyId/access-control/users/:userId', ...adminCompany, accessControl.updateUserAccess);
app.delete('/api/admin/companies/:companyId/access-control/users/:userId/overrides', ...adminCompany, accessControl.resetUserAccess);

// Product catalog. Owner menulis, member hanya membaca.
const productController = new ProductController(
  new ProductCategoryUseCase(prisma),
  new ProductUseCase(prisma),
  new CharacteristicUseCase(prisma),
  new ProductMediaUseCase(prisma),
  new ProductUnitUseCase(prisma),
  new AttributeUseCase(prisma)
);
const ownerOnly = requireRole('owner');
const pc = productController;
app.get('/api/categories', authMiddleware, pc.listCategories);
app.get('/api/categories/:id', authMiddleware, pc.getCategory);
app.post('/api/categories', authMiddleware, ownerOnly, pc.createCategory);
app.put('/api/categories/:id', authMiddleware, ownerOnly, pc.updateCategory);
app.delete('/api/categories/:id', authMiddleware, ownerOnly, pc.deleteCategory);
app.get('/api/products', authMiddleware, pc.listProducts);
app.get('/api/products/:id', authMiddleware, pc.getProduct);
app.get('/api/products/:id/edit-data', authMiddleware, pc.getProductEdit);
const projectUploads = upload.fields([{ name: 'covers', maxCount: 10 }, { name: 'typeImages', maxCount: 500 }, { name: 'typeVariantImages', maxCount: 500 }, { name: 'unitImages', maxCount: 500 }, { name: 'siteplan', maxCount: 1 }, { name: 'presentation', maxCount: 1 }]);
app.post('/api/products', authMiddleware, ownerOnly, projectUploads, pc.createProduct);
app.put('/api/products/:id', authMiddleware, ownerOnly, projectUploads, pc.updateProduct);
app.delete('/api/products/:id', authMiddleware, ownerOnly, pc.deleteProduct);
const typeUploads = upload.fields([{ name: 'typeImages', maxCount: 5 }, { name: 'typeVariantImages', maxCount: 500 }]);
app.post('/api/products/:id/variants', authMiddleware, ownerOnly, typeUploads, pc.createVariant);
app.put('/api/products/:id/variants/:variantId', authMiddleware, ownerOnly, typeUploads, pc.updateVariant);
app.delete('/api/products/:id/variants/:variantId', authMiddleware, ownerOnly, pc.deleteVariant);
app.post('/api/products/:id/attributes', authMiddleware, ownerOnly, pc.createAttribute);
app.put('/api/products/:id/attributes/:attributeId', authMiddleware, ownerOnly, pc.updateAttribute);
app.delete('/api/products/:id/attributes/:attributeId', authMiddleware, ownerOnly, pc.deleteAttribute);
app.get('/api/products/:id/unit-photos', authMiddleware, pc.listUnitPhotos);
app.get('/api/products/:id/media', authMiddleware, pc.listMedia);
app.post('/api/products/:id/media', authMiddleware, ownerOnly, upload.single('file'), pc.uploadMedia);
app.post('/api/products/:id/media-links', authMiddleware, ownerOnly, pc.addMediaLink);
app.patch('/api/media/:id', authMiddleware, ownerOnly, pc.updateMedia);
app.delete('/api/media/:id', authMiddleware, ownerOnly, pc.deleteMedia);
app.get('/api/attributes', authMiddleware, pc.listAttributeDefinitions);
app.post('/api/attributes', authMiddleware, ownerOnly, pc.createAttributeDefinition);
app.put('/api/attributes/:id', authMiddleware, ownerOnly, pc.updateAttributeDefinition);
app.delete('/api/attributes/:id', authMiddleware, ownerOnly, pc.deleteAttributeDefinition);
// Konfigurasi fasilitas proyek per company. Semua user membaca, owner mengubah.
const projectFacilities = new ProjectFacilityController(new ProjectFacilityUseCase(prisma));
app.get('/api/project-facilities', authMiddleware, projectFacilities.list);
app.post('/api/project-facilities', authMiddleware, ownerOnly, projectFacilities.create);
app.put('/api/project-facilities/:id', authMiddleware, ownerOnly, projectFacilities.update);
app.delete('/api/project-facilities/:id', authMiddleware, ownerOnly, projectFacilities.remove);

// Cost Management (penggabungan CBS) — master data: /api/cost/master/:kind (categories, vendors, item-descriptions).
const costMaster = new CostMasterController(new CostMasterUseCase(prisma));
app.get('/api/cost/master/:kind', authMiddleware, requirePermission('cost.master.view'), costMaster.list);
app.post('/api/cost/master/:kind', authMiddleware, requirePermission('cost.master.manage'), costMaster.create);
app.put('/api/cost/master/:kind/:id', authMiddleware, requirePermission('cost.master.manage'), costMaster.update);
app.delete('/api/cost/master/:kind/:id', authMiddleware, requirePermission('cost.master.manage'), costMaster.remove);

// Finance: master rekening kas & bank.
const financeAccounts = new FinanceAccountController(new FinanceAccountUseCase(prisma));
app.get('/api/cost/finance/accounts', authMiddleware, requirePermission('cost.finance.view'), financeAccounts.list);
app.post('/api/cost/finance/accounts', authMiddleware, requirePermission('cost.finance.manage'), financeAccounts.create);
app.put('/api/cost/finance/accounts/:id', authMiddleware, requirePermission('cost.finance.manage'), financeAccounts.update);
app.delete('/api/cost/finance/accounts/:id', authMiddleware, requirePermission('cost.finance.manage'), financeAccounts.remove);
const financeExpenseCategories = new FinanceExpenseCategoryController(new FinanceExpenseCategoryUseCase(prisma));
app.get('/api/cost/finance/expense-categories', authMiddleware, requirePermission('cost.finance.view'), financeExpenseCategories.list);
app.post('/api/cost/finance/expense-categories', authMiddleware, requirePermission('cost.finance.manage'), financeExpenseCategories.create);
app.put('/api/cost/finance/expense-categories/:id', authMiddleware, requirePermission('cost.finance.manage'), financeExpenseCategories.update);
app.delete('/api/cost/finance/expense-categories/:id', authMiddleware, requirePermission('cost.finance.manage'), financeExpenseCategories.remove);
const financeOptions = new FinanceOptionsController(new FinanceOptionsUseCase(prisma));
app.get('/api/cost/finance/options', authMiddleware, financeOptions.options);
const financeTransactions = new FinanceTransactionController(new FinanceTransactionUseCase(prisma));
const FINANCE_TRX = '/api/cost/finance/transactions';
const financeAttachments = upload.array('attachments', MAX_FINANCE_ATTACHMENTS);
app.get(FINANCE_TRX, authMiddleware, requirePermission('cost.finance.view'), financeTransactions.list);
app.post(FINANCE_TRX, authMiddleware, requirePermission('cost.finance.manage'), financeAttachments, financeTransactions.create);
app.get(`${FINANCE_TRX}/:id`, authMiddleware, requirePermission('cost.finance.view'), financeTransactions.detail);
app.put(`${FINANCE_TRX}/:id`, authMiddleware, requirePermission('cost.finance.manage'), financeAttachments, financeTransactions.update);
app.delete(`${FINANCE_TRX}/:id`, authMiddleware, requirePermission('cost.finance.manage'), financeTransactions.remove);
app.post(`${FINANCE_TRX}/:id/confirm`, authMiddleware, requirePermission('cost.finance.manage'), financeTransactions.confirm);
app.post(`${FINANCE_TRX}/:id/reject`, authMiddleware, requirePermission('cost.finance.manage'), financeTransactions.reject);
const financeLedger = new FinanceLedgerController(new FinanceLedgerUseCase(prisma));
app.get('/api/cost/finance/ledger', authMiddleware, requirePermission('cost.finance.view'), financeLedger.ledger);
const financeCashBankReport = new FinanceCashBankReportController(new FinanceCashBankReportUseCase(prisma));
app.get('/api/cost/finance/reports/cash-bank', authMiddleware, requirePermission('cost.finance.view'), financeCashBankReport.report);
const financeProfitLossReport = new FinanceProfitLossReportController(new FinanceProfitLossReportUseCase(prisma));
app.get('/api/cost/finance/reports/profit-loss', authMiddleware, requirePermission('cost.finance.view'), financeProfitLossReport.report);

const costDashboard = new CostDashboardController(new CostDashboardUseCase(prisma));
app.get('/api/cost/dashboard', authMiddleware, requirePermission('cost.projects.view'), costDashboard.overview);

const costProjects = new CostProjectController(new CostProjectUseCase(prisma));
const viewCostProjects = requirePermission('cost.projects.view');
const manageCostProjects = requirePermission('cost.projects.manage');
app.get('/api/cost/projects', authMiddleware, viewCostProjects, costProjects.list);
app.post('/api/cost/projects', authMiddleware, manageCostProjects, upload.single('image'), costProjects.create);
app.get('/api/cost/projects/member-options', authMiddleware, manageCostProjects, costProjects.memberOptions);
app.get('/api/cost/projects/:id', authMiddleware, viewCostProjects, costProjects.detail);
app.put('/api/cost/projects/:id', authMiddleware, manageCostProjects, upload.single('image'), costProjects.update);
app.delete('/api/cost/projects/:id', authMiddleware, manageCostProjects, costProjects.remove);
app.put('/api/cost/projects/:id/members', authMiddleware, manageCostProjects, costProjects.setMembers);
app.put('/api/cost/projects/:id/categories', authMiddleware, manageCostProjects, costProjects.setCategories);

const costWbs = new CostWbsController(new CostWbsUseCase(prisma));
const viewCostPlanning = requirePermission('cost.planning.view');
const manageCostPlanning = requirePermission('cost.planning.manage');
app.get('/api/cost/projects/:id/wbs', authMiddleware, viewCostPlanning, costWbs.tree);
app.post('/api/cost/projects/:id/wbs', authMiddleware, manageCostPlanning, costWbs.create);
app.put('/api/cost/projects/:id/wbs/:itemId', authMiddleware, manageCostPlanning, costWbs.update);
app.delete('/api/cost/projects/:id/wbs/:itemId', authMiddleware, manageCostPlanning, costWbs.remove);
app.post('/api/cost/projects/:id/wbs/:itemId/move', authMiddleware, manageCostPlanning, costWbs.move);
app.post('/api/cost/projects/:id/wbs/:itemId/reparent', authMiddleware, manageCostPlanning, costWbs.reparent);
app.post('/api/cost/projects/:id/wbs/:itemId/place', authMiddleware, manageCostPlanning, costWbs.place);

const costSchedule = new CostScheduleController(new CostScheduleUseCase(prisma));
app.get('/api/cost/projects/:id/schedule', authMiddleware, viewCostPlanning, costSchedule.overview);
app.put('/api/cost/projects/:id/schedule', authMiddleware, manageCostPlanning, costSchedule.save);

const costTermins = new CostTerminController(new CostTerminUseCase(prisma));
app.get('/api/cost/projects/:id/termins', authMiddleware, viewCostPlanning, costTermins.overview);
app.post('/api/cost/projects/:id/termins', authMiddleware, manageCostPlanning, costTermins.create);
app.put('/api/cost/projects/:id/termins/:terminId', authMiddleware, manageCostPlanning, costTermins.update);
app.delete('/api/cost/projects/:id/termins/:terminId', authMiddleware, manageCostPlanning, costTermins.remove);
app.put('/api/cost/projects/:id/termins/:terminId/allocations', authMiddleware, manageCostPlanning, costTermins.setAllocations);

const costAddendums = new CostAddendumController(new CostAddendumUseCase(prisma));
app.get('/api/cost/projects/:id/addendums', authMiddleware, viewCostPlanning, costAddendums.list);
app.post('/api/cost/projects/:id/addendums', authMiddleware, manageCostPlanning, upload.single('document'), costAddendums.create);
app.put('/api/cost/projects/:id/addendums/:addendumId', authMiddleware, manageCostPlanning, upload.single('document'), costAddendums.update);
app.delete('/api/cost/projects/:id/addendums/:addendumId', authMiddleware, manageCostPlanning, costAddendums.remove);

const costIns = new CostInController(new CostInUseCase(prisma));
const createCostIn = requirePermission('cost.in.create');
app.get('/api/cost/projects/:id/cost-in', authMiddleware, requirePermission('cost.in.view'), costIns.overview);
app.post('/api/cost/projects/:id/cost-in', authMiddleware, createCostIn, upload.single('proof'), costIns.create);
app.put('/api/cost/projects/:id/cost-in/:costInId', authMiddleware, createCostIn, upload.single('proof'), costIns.update);
app.delete('/api/cost/projects/:id/cost-in/:costInId', authMiddleware, createCostIn, costIns.remove);

const costOuts = new CostOutController(new CostOutUseCase(prisma));
const viewCostOut = requirePermission('cost.out.view');
const createCostOut = requirePermission('cost.out.create');
const approveCostOut = requirePermission('cost.out.approve');
const COST_OUT = '/api/cost/projects/:id/cost-out';
app.get('/api/cost/approvals', authMiddleware, approveCostOut, costOuts.approvals);
app.get(COST_OUT, authMiddleware, viewCostOut, costOuts.list);
app.get(`${COST_OUT}/options`, authMiddleware, createCostOut, costOuts.options);
app.post(COST_OUT, authMiddleware, createCostOut, upload.single('nota'), costOuts.create);
app.post(`${COST_OUT}/record`, authMiddleware, createCostOut, upload.fields([{ name: 'nota', maxCount: 1 }, { name: 'paymentProof', maxCount: 1 }]), costOuts.record);
app.get(`${COST_OUT}/:costOutId`, authMiddleware, viewCostOut, costOuts.detail);
app.put(`${COST_OUT}/:costOutId`, authMiddleware, createCostOut, upload.single('nota'), costOuts.update);
app.delete(`${COST_OUT}/:costOutId`, authMiddleware, createCostOut, costOuts.remove);
app.post(`${COST_OUT}/:costOutId/process`, authMiddleware, approveCostOut, costOuts.process);
app.post(`${COST_OUT}/:costOutId/approve`, authMiddleware, approveCostOut, upload.single('paymentProof'), costOuts.approve);
app.post(`${COST_OUT}/:costOutId/reject`, authMiddleware, approveCostOut, costOuts.reject);

const costProgress = new CostProgressController(new CostProgressUseCase(prisma));
const viewCostProgress = requirePermission('cost.progress.view');
const createCostProgress = requirePermission('cost.progress.create');
app.get('/api/cost/projects/:id/progress', authMiddleware, viewCostProgress, costProgress.overview);
app.get('/api/cost/projects/:id/progress/reports', authMiddleware, viewCostProgress, costProgress.reports);
app.post('/api/cost/projects/:id/progress/reports', authMiddleware, createCostProgress, upload.array('photos', 5), costProgress.create);
app.delete('/api/cost/projects/:id/progress/reports/:reportId', authMiddleware, createCostProgress, costProgress.remove);

const costReport = new CostReportController(new CostReportUseCase(prisma));
const viewCostReport = requirePermission('cost.report.view');
app.get('/api/cost/projects/:id/report', authMiddleware, viewCostReport, costReport.overview);
app.get('/api/cost/projects/:id/report/wbs/:wbsItemId', authMiddleware, viewCostReport, costReport.itemDetail);
app.get('/api/units', authMiddleware, pc.listUnits);
app.get('/api/characteristics', authMiddleware, pc.listCharacteristics);
app.post('/api/characteristics', authMiddleware, ownerOnly, pc.createCharacteristic);
app.put('/api/characteristics/:id', authMiddleware, ownerOnly, pc.updateCharacteristic);
app.delete('/api/characteristics/:id', authMiddleware, ownerOnly, pc.deleteCharacteristic);

const reservationController = new ReservationController(new ReservationUseCase(prisma));
app.get('/api/reservations', authMiddleware, requirePermission('reservations.view'), reservationController.list);
app.post('/api/reservations', authMiddleware, requirePermission('reservations.create'), reservationController.create);
app.get('/api/reservations/lead-options', authMiddleware, requirePermission('reservations.create'), reservationController.leadOptions);
app.get('/api/reservations/:id', authMiddleware, requirePermission('reservations.view'), reservationController.get);
app.patch('/api/reservations/:id', authMiddleware, requirePermission('reservations.manage'), reservationController.update);
app.patch('/api/reservations/:id/status', authMiddleware, requirePermission('reservations.manage'), reservationController.updateStatus);

const availabilityController = new AvailabilityController(new AvailabilityUseCase(prisma));
app.get('/api/availability', authMiddleware, requirePermission('availability.view'), availabilityController.overview);
app.get('/api/availability/:projectRef', authMiddleware, requirePermission('availability.view'), availabilityController.project);
app.get(
  '/api/availability/:projectRef/hierarchy/:nodeRef',
  authMiddleware,
  requirePermission('availability.view'),
  availabilityController.hierarchyNode
);
app.get('/api/availability/:projectRef/clusters/:clusterRef', authMiddleware, requirePermission('availability.view'), availabilityController.cluster);
app.get(
  '/api/availability/:projectRef/clusters/:clusterRef/units/:unitRef',
  authMiddleware,
  requirePermission('availability.view'),
  availabilityController.unit
);

// Konfigurasi Leads Label (Temperature dan Tags) per company. Semua user membaca, owner mengubah.
const leadLabels = new LeadLabelController(new LeadLabelUseCase(prisma));
app.get('/api/lead-labels', authMiddleware, leadLabels.list);
app.post('/api/lead-labels', authMiddleware, requirePermission('crm-config.labels.manage'), leadLabels.create);
app.put('/api/lead-labels/:id', authMiddleware, requirePermission('crm-config.labels.manage'), leadLabels.update);
app.delete('/api/lead-labels/:id', authMiddleware, requirePermission('crm-config.labels.manage'), leadLabels.remove);

// Konfigurasi Leads Source per company (tabel `source`, tipe lead). Semua user membaca, owner mengubah.
const leadSources = new LeadSourceController(new LeadSourceUseCase(prisma));
app.get('/api/lead-sources', authMiddleware, leadSources.list);
app.post('/api/lead-sources', authMiddleware, requirePermission('crm-config.lead-sources.manage'), leadSources.create);
app.put('/api/lead-sources/:id', authMiddleware, requirePermission('crm-config.lead-sources.manage'), leadSources.update);
app.delete('/api/lead-sources/:id', authMiddleware, requirePermission('crm-config.lead-sources.manage'), leadSources.remove);

const leadCampaigns = new LeadCampaignController(new LeadCampaignUseCase(prisma));
app.get('/api/lead-campaigns', authMiddleware, leadCampaigns.list);
app.post('/api/lead-campaigns', authMiddleware, requirePermission('crm-config.lead-sources.manage'), leadCampaigns.create);
app.put('/api/lead-campaigns/:id', authMiddleware, requirePermission('crm-config.lead-sources.manage'), leadCampaigns.update);
app.delete('/api/lead-campaigns/:id', authMiddleware, requirePermission('crm-config.lead-sources.manage'), leadCampaigns.remove);

// Form Add Lead dari template default: semua user login dapat membaca dan mengirim.
const leadForm = new LeadFormSubmissionController(new LeadFormSubmissionUseCase(prisma));
app.get('/api/lead-form', authMiddleware, leadForm.defaultForm);
app.post('/api/lead-form/submissions', authMiddleware, dealDocumentUploads, leadForm.submit);
// Form Tambah/Edit Deal dari template Deal (CRM Configuration → Form Template → Deals).
const dealForm = new DealFormController(new DealFormUseCase(prisma));
app.get('/api/deal-form', authMiddleware, requirePermission('deals.view'), dealForm.defaultForm);
app.get('/api/deal/:id/form', authMiddleware, requirePermission('deals.view'), dealForm.dealForm);

const leadActivityTypes = new LeadActivityTypeController(new LeadActivityTypeUseCase(prisma));
app.get('/api/lead-activity-types', authMiddleware, leadActivityTypes.list);
app.post('/api/lead-activity-types', authMiddleware, requirePermission('crm-config.lead-activities.manage'), leadActivityTypes.create);
app.put('/api/lead-activity-types/:id', authMiddleware, requirePermission('crm-config.lead-activities.manage'), leadActivityTypes.update);
app.delete('/api/lead-activity-types/:id', authMiddleware, requirePermission('crm-config.lead-activities.manage'), leadActivityTypes.remove);

const leadArchiveCategories = new LeadArchiveCategoryController(new LeadArchiveCategoryUseCase(prisma));
app.get('/api/lead-archive-categories', authMiddleware, leadArchiveCategories.list);
app.post('/api/lead-archive-categories', authMiddleware, requirePermission('crm-config.archive-categories.manage'), leadArchiveCategories.create);
app.put('/api/lead-archive-categories/reorder', authMiddleware, requirePermission('crm-config.archive-categories.manage'), leadArchiveCategories.reorder);
app.put('/api/lead-archive-categories/:id', authMiddleware, requirePermission('crm-config.archive-categories.manage'), leadArchiveCategories.update);
app.delete('/api/lead-archive-categories/:id', authMiddleware, requirePermission('crm-config.archive-categories.manage'), leadArchiveCategories.remove);

// Konfigurasi pipeline (tahapan Lead/Deal beserta evidence) per company. Semua user membaca, owner mengubah.
const pipelineStages = new PipelineStageController(new PipelineStageUseCase(prisma));
app.get('/api/pipeline-stages', authMiddleware, pipelineStages.list);
app.post('/api/pipeline-stages', authMiddleware, requirePipelinePermission('manage'), pipelineStages.create);
app.put('/api/pipeline-stages/reorder', authMiddleware, requirePipelinePermission('manage'), pipelineStages.reorder);
app.put('/api/pipeline-stages/:id', authMiddleware, requirePipelinePermission('manage'), pipelineStages.update);
app.delete('/api/pipeline-stages/:id', authMiddleware, requirePipelinePermission('manage'), pipelineStages.remove);

// Konfigurasi Form Template (custom field Lead, berversi) per company. Semua user membaca, owner mengubah.
const formTemplates = new LeadFormTemplateController(new LeadFormTemplateUseCase(prisma));
app.get('/api/lead-form-templates', authMiddleware, formTemplates.list);
app.get('/api/lead-form-templates/:id', authMiddleware, formTemplates.get);
app.get('/api/lead-form-templates/:id/versions', authMiddleware, formTemplates.versions);
app.post('/api/lead-form-templates', authMiddleware, requirePermission('crm-config.form-templates.manage'), formTemplates.create);
app.post('/api/lead-form-templates/:id/duplicate', authMiddleware, requirePermission('crm-config.form-templates.manage'), formTemplates.duplicate);
app.put('/api/lead-form-templates/:id', authMiddleware, requirePermission('crm-config.form-templates.manage'), formTemplates.update);
app.delete('/api/lead-form-templates/:id', authMiddleware, requirePermission('crm-config.form-templates.manage'), formTemplates.remove);

// Unit price management (CRM-51, CRM-52, CRM-53). Sementara hanya owner yang menulis.
const unitPrices = new UnitPriceController(new UnitPriceUseCase(prisma));
app.get('/api/unit-prices', authMiddleware, requirePermission('pricing.view'), unitPrices.list);
app.post('/api/unit-prices/bulk-adjustments', authMiddleware, requirePermission('pricing.manage'), unitPrices.createBulkAdjustment);
app.get('/api/unit-prices/:unitId', authMiddleware, requirePermission('pricing.view'), unitPrices.detail);
app.get('/api/unit-prices/:unitId/history', authMiddleware, requirePermission('pricing.view'), unitPrices.history);
app.post('/api/unit-prices/:unitId/adjustments', authMiddleware, requirePermission('pricing.manage'), unitPrices.createAdjustment);
app.get('/api/unit-price-adjustments', authMiddleware, requirePermission('pricing.view'), unitPrices.listAdjustments);
app.post('/api/unit-price-adjustments/:id/approve', authMiddleware, requirePermission('pricing.manage'), unitPrices.approve);
app.post('/api/unit-price-adjustments/:id/reject', authMiddleware, requirePermission('pricing.manage'), unitPrices.reject);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Hexavara CRM API is running' });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  return respondWithError(res, error);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running internally on port ${PORT}`);
});
