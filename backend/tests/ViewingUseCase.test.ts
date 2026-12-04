import { jest } from '@jest/globals';
import { ViewingUseCase } from '../src/usecases/viewing/ViewingUseCase.js';

describe('ViewingUseCase tenant isolation', () => {
  it('does not fail a viewing that is outside the authenticated tenant', async () => {
    const viewingRepository = {
      findOne: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    };
    const statusRepository = { findOne: jest.fn() };
    const useCase = new ViewingUseCase(
      viewingRepository as never,
      statusRepository as never,
      {} as never,
      {} as never
    );

    await expect(useCase.failViewing('viewing-1', 'tenant-1', 'No show')).rejects.toThrow(
      'Viewing not found'
    );

    expect(viewingRepository.findOne).toHaveBeenCalledWith(
      { id: 'viewing-1', tenantId: 'tenant-1' },
      expect.any(Object)
    );
    expect(statusRepository.findOne).not.toHaveBeenCalled();
    expect(viewingRepository.update).not.toHaveBeenCalled();
  });

  it('rejects a product unit from another project before creating a survey', async () => {
    const prisma = {
      inventorySlot: { findFirst: jest.fn() },
      lead: {
        findFirst: jest.fn().mockResolvedValue({ id: 'lead-1', projectId: 'project-1' }),
      },
      location: { findFirst: jest.fn() },
      productUnit: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'unit-1',
          variant: { productId: 'project-2' },
        }),
      },
      source: { findFirst: jest.fn() },
      user: { findFirst: jest.fn() },
      status: { findFirst: jest.fn() },
    };
    const useCase = new ViewingUseCase(
      {} as never,
      {} as never,
      {} as never,
      prisma as never
    );

    await expect(
      useCase.createViewing({
        tenantId: 'tenant-1',
        leadId: 'lead-1',
        productUnitId: 'unit-1',
        scheduledAt: new Date(),
      })
    ).rejects.toThrow('Product unit does not belong to the Lead project');
  });
});
