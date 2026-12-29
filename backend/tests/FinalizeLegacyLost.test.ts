import { jest } from '@jest/globals';
import { DealDetailUseCase } from '../src/usecases/deal/DealDetailUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const request = (over: Record<string, unknown> = {}) => ({
  id: 'r-1',
  tenantId: 't-1',
  dealId: 'd-1',
  reason: 'Pembiayaan ditolak',
  chronology: 'Tidak jadi pengajuan',
  requestedById: 'u-1',
  deal: { refCode: 'DEAL-1', status: { isFailedStatus: false } },
  ...over,
});

function setup(rows: unknown[], claimedCount = 1) {
  const tx = {
    dealLostRequest: { updateMany: fn({ count: claimedCount }) },
    dealActivity: { create: fn({}) },
    auditLog: { create: fn({}) },
  };
  const db = {
    dealLostRequest: { findMany: fn(rows) },
    status: { findFirst: fn({ id: 'lost' }) },
    $transaction: jest.fn(async (work: (client: typeof tx) => unknown) => work(tx)),
  };
  const useCase = new DealDetailUseCase(db as never);
  const applyLost = jest.fn<(...args: any[]) => any>().mockResolvedValue(undefined);
  (useCase as any).applyLost = applyLost;
  return { useCase, db, tx, applyLost };
}

describe('finalizeLegacyLostRequests', () => {
  it('only lists pending requests without --apply', async () => {
    const { useCase, db } = setup([request()]);
    expect(await useCase.finalizeLegacyLostRequests({ apply: false })).toEqual([{ requestId: 'r-1', deal: 'DEAL-1', outcome: 'pending' }]);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('approves the request on behalf of the requester and marks the deal Lost', async () => {
    const { useCase, tx, applyLost } = setup([request()]);
    expect(await useCase.finalizeLegacyLostRequests({ apply: true })).toEqual([{ requestId: 'r-1', deal: 'DEAL-1', outcome: 'lost' }]);
    expect(tx.dealLostRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'r-1', tenantId: 't-1', status: 'PENDING' }, data: expect.objectContaining({ status: 'APPROVED', reviewedById: 'u-1' }) }),
    );
    expect(applyLost).toHaveBeenCalledWith(tx, 'd-1', { tenantId: 't-1', userId: 'u-1' }, 'lost', 'Pembiayaan ditolak', 'Tidak jadi pengajuan');
  });

  it('only closes the request when the deal is already Lost, and keeps going after a failure', async () => {
    const { useCase, applyLost } = setup([request({ deal: { refCode: 'DEAL-1', status: { isFailedStatus: true } } }), request({ id: 'r-2', deal: { refCode: 'DEAL-2', status: null } })]);
    applyLost.mockRejectedValueOnce(new Error('Unit A-02 berstatus BOOKED'));
    expect(await useCase.finalizeLegacyLostRequests({ apply: true })).toEqual([
      { requestId: 'r-1', deal: 'DEAL-1', outcome: 'already-lost' },
      { requestId: 'r-2', deal: 'DEAL-2', outcome: 'failed', error: 'Unit A-02 berstatus BOOKED' },
    ]);
    expect(applyLost).toHaveBeenCalledTimes(1);
  });
});
