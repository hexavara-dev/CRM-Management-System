import { jest } from '@jest/globals';
import { AuthUseCases } from '../src/usecases/auth/AuthUseCases.js';

describe('AuthUseCases account authorization', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  it('prevents the owner from removing their own owner role', async () => {
    const userRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'owner-1',
        tenantId: 'tenant-1',
        role: 'owner',
      }),
      update: jest.fn(),
    };
    const useCases = new AuthUseCases(userRepository as never, {} as never);

    await expect(
      useCases.updateAccount('owner-1', 'owner', 'tenant-1', 'owner-1', {
        role: 'member',
      })
    ).rejects.toThrow('Owners cannot remove their own owner role');
    expect(userRepository.update).not.toHaveBeenCalled();
  });
});

describe('AuthUseCases own password change', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  async function setup() {
    const bcrypt = (await import('bcryptjs')).default;
    const userRepository = {
      findById: jest.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'u-1', password: await bcrypt.hash('lama12345', 4) }),
      update: jest.fn<() => Promise<unknown>>().mockResolvedValue({}),
    };
    return { userRepository, useCases: new AuthUseCases(userRepository as never, {} as never) };
  }

  it('changes the password when the current password matches', async () => {
    const { userRepository, useCases } = await setup();
    await useCases.changeOwnPassword('u-1', 'lama12345', 'baru12345');
    const [, data] = userRepository.update.mock.calls[0] as unknown as [string, { password: string }];
    expect(data.password).toMatch(/^\$2/);
  });

  it('rejects a wrong current password, a short new password and an unchanged password', async () => {
    const { userRepository, useCases } = await setup();
    await expect(useCases.changeOwnPassword('u-1', 'salah1234', 'baru12345')).rejects.toThrow(/password lama tidak sesuai/);
    await expect(useCases.changeOwnPassword('u-1', 'lama12345', 'pendek')).rejects.toThrow(/between 8 and 128/);
    await expect(useCases.changeOwnPassword('u-1', 'lama12345', 'lama12345')).rejects.toThrow(/harus berbeda/);
    expect(userRepository.update).not.toHaveBeenCalled();
  });
});
