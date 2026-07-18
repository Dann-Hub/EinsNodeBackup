import { DuesConfigController } from './dues-config.controller';
import { DuesConfigService } from './dues-config.service';
import { AuthRequest } from '../users/users.controller';

describe('DuesConfigController', () => {
  let controller: DuesConfigController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    getActive: jest.Mock;
    findByYear: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  const req = {
    user: { id: 'admin-1', email: 'admin@example.com' },
  } as unknown as AuthRequest;

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      getActive: jest.fn(),
      findByYear: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };
    controller = new DuesConfigController(
      service as unknown as DuesConfigService,
    );
  });

  it('create delegates with the acting user', async () => {
    const config = { id: 'cfg-1' };
    service.create.mockResolvedValue(config);
    const dto = {
      itemName: 'Dues',
      amount: 100,
      paymentAccountId: 'acct-uuid-1',
    };

    const result = await controller.create(dto, req);

    expect(service.create).toHaveBeenCalledWith(dto, req.user);
    expect(result).toBe(config);
  });

  describe('findAll isActive query coercion', () => {
    it.each([
      ['true', true],
      ['false', false],
      [undefined, undefined],
      ['banana', undefined],
    ])('maps %p to %p', async (input, expected) => {
      service.findAll.mockResolvedValue([]);

      await controller.findAll(undefined, undefined, input);

      expect(service.findAll).toHaveBeenCalledWith({
        search: undefined,
        year: undefined,
        isActive: expected,
      });
    });
  });

  it('update delegates', async () => {
    service.update.mockResolvedValue({ id: 'cfg-1' });
    const dto = { amount: 120 };

    await controller.update('2025/2026', 'Dues', dto, req);

    expect(service.update).toHaveBeenCalledWith(
      '2025/2026',
      'Dues',
      dto,
      req.user,
    );
  });

  it('remove delegates', async () => {
    service.remove.mockResolvedValue(undefined);

    await controller.remove('2025/2026', 'Dues', req);

    expect(service.remove).toHaveBeenCalledWith('2025/2026', 'Dues', req.user);
  });
});
