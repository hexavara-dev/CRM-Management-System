import { jest } from '@jest/globals';
import type { NextFunction, Request, Response } from 'express';
import { uploadTenantAccessMiddleware } from '../src/presentation/middlewares/UploadAccessMiddleware.js';

function createResponseMock() {
  const response: any = {};
  response.status = jest.fn().mockReturnValue(response);
  response.json = jest.fn().mockReturnValue(response);
  return response as Response;
}

describe('uploadTenantAccessMiddleware', () => {
  it('allows a file path owned by the authenticated tenant', () => {
    const request = {
      path: '/tenant-1/lead/lead-1/document.pdf',
      user: { tenantId: 'tenant-1' },
    } as unknown as Request;
    const response = createResponseMock();
    const next = jest.fn() as NextFunction;

    uploadTenantAccessMiddleware(request, response, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('hides files owned by another tenant', () => {
    const request = {
      path: '/tenant-2/lead/lead-1/document.pdf',
      user: { tenantId: 'tenant-1' },
    } as unknown as Request;
    const response = createResponseMock() as any;
    const next = jest.fn() as NextFunction;

    uploadTenantAccessMiddleware(request, response, next);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({ error: 'File tidak ditemukan.' });
  });

  it('rejects malformed encoded paths', () => {
    const request = {
      path: '/%E0%A4%A/document.pdf',
      user: { tenantId: 'tenant-1' },
    } as unknown as Request;
    const response = createResponseMock() as any;
    const next = jest.fn() as NextFunction;

    uploadTenantAccessMiddleware(request, response, next);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(400);
  });
});

describe('uploadTenantAccessMiddleware super admin', () => {
  it('lets a super admin read files of any company', () => {
    const next = jest.fn() as NextFunction;
    uploadTenantAccessMiddleware(
      { path: '/tenant-2/company/logo.png', user: { tenantId: 'platform', superAdmin: true } } as unknown as Request,
      createResponseMock(),
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
  });
});
