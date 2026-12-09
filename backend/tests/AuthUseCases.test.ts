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

describe('AuthUseCases login status', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  it('rejects an inactive user only after the password matches', async () => {
    const bcrypt = (await import('bcryptjs')).default;
    const user = { id: 'u-1', email: 'a@b.id', tenantId: 't-1', role: 'member', isActive: false, password: await bcrypt.hash('benar1234', 4) };
    const useCases = new AuthUseCases({ findOne: jest.fn<() => Promise<unknown>>().mockResolvedValue(user) } as never, {} as never);
    await expect(useCases.login('a@b.id', 'salah1234')).rejects.toThrow('Invalid email or password');
    await expect(useCases.login('a@b.id', 'benar1234')).rejects.toThrow(/^Akun Anda tidak aktif/);
    await expect(
      new AuthUseCases({ findOne: jest.fn<() => Promise<unknown>>().mockResolvedValue({ ...user, isActive: true }) } as never, {} as never).login('a@b.id', 'benar1234')
    ).resolves.toMatchObject({ user: { id: 'u-1' } });
  });
});

describe('AuthUseCases team members', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-jwt-secret';
  });

  function setup() {
    const userRepository = {
      findOne: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
      create: jest.fn(async (data: any) => ({ id: 'u-new', ...data })),
    };
    return { userRepository, useCases: new AuthUseCases(userRepository as never, {} as never) };
  }

  it('creates sales by default and cost management roles on request', async () => {
    const { userRepository, useCases } = setup();
    await useCases.register('rahasia123', 'A', 'a@b.id', 't-1');
    await useCases.register('rahasia123', 'B', 'b@b.id', 't-1', 'project_manager');
    await useCases.register('rahasia123', 'C', 'c@b.id', 't-1', 'mandor');
    expect(userRepository.create.mock.calls.map(([data]: any) => data.role)).toEqual(['member', 'project_manager', 'mandor']);
  });

  it('does not let the team page create admins or super admins', async () => {
    const { userRepository, useCases } = setup();
    for (const role of ['owner', 'super_admin', 'hacker']) {
      await expect(useCases.register('rahasia123', 'A', 'a@b.id', 't-1', role)).rejects.toThrow(/Invalid role/);
    }
    expect(userRepository.create).not.toHaveBeenCalled();
  });
});
