import { jest } from '@jest/globals';
import { DealController } from '../src/presentation/controllers/DealController.js';

function response() {
  const res: any = { locals: {} };
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

function setup(deal: Record<string, unknown> = { id: 'd-1', assignedUserId: 'u-other' }) {
  const useCases = {
    getAllDeals: jest.fn<(...args: any[]) => any>().mockResolvedValue({ data: [], meta: {}, summary: {} }),
    getDeal: jest.fn<(...args: any[]) => any>().mockResolvedValue(deal),
  };
  return { useCases, controller: new DealController(useCases as never) };
}

describe('DealController sales scoping', () => {
  it('limits non-owners to their own deals and ignores the assignedUserId query', async () => {
    const { useCases, controller } = setup();
    await controller.getAll({ user: { tenantId: 't-1', userId: 'u-sales', role: 'sales' }, query: { assignedUserId: 'u-other' } } as never, response());
    expect(useCases.getAllDeals.mock.calls[0]![3]).toMatchObject({ assignedUserId: 'u-sales' });
  });

  it('lets owners see every deal or filter by sales', async () => {
    const { useCases, controller } = setup();
    await controller.getAll({ user: { tenantId: 't-1', userId: 'u-owner', role: 'owner' }, query: {} } as never, response());
    expect(useCases.getAllDeals.mock.calls[0]![3]).not.toHaveProperty('assignedUserId');
    await controller.getAll({ user: { tenantId: 't-1', userId: 'u-owner', role: 'owner' }, query: { assignedUserId: 'u-other' } } as never, response());
    expect(useCases.getAllDeals.mock.calls[1]![3]).toMatchObject({ assignedUserId: 'u-other' });
  });

  it('hides another sales deal detail from non-owners', async () => {
    const { controller } = setup();
    const res = response();
    await controller.getById({ user: { tenantId: 't-1', userId: 'u-sales', role: 'sales' }, params: { id: 'd-1' } } as never, res);
    expect(res.status).toHaveBeenCalledWith(404);
    const own = setup({ id: 'd-2', assignedUserId: 'u-sales' });
    const ok = response();
    await own.controller.getById({ user: { tenantId: 't-1', userId: 'u-sales', role: 'sales' }, params: { id: 'd-2' } } as never, ok);
    expect(ok.status).toHaveBeenCalledWith(200);
  });
});
