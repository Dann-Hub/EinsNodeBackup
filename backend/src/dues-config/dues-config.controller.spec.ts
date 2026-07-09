import { DuesConfigController } from './dues-config.controller';
import { DuesConfigService } from './dues-config.service';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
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
  let gateway: { emitAdminUpdate: jest.Mock; emitGlobalUpdate: jest.Mock };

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
    gateway = { emitAdminUpdate: jest.fn(), emitGlobalUpdate: jest.fn() };
    controller = new DuesConfigController(
      service as unknown as DuesConfigService,
      gateway as unknown as DashboardGateway,
    );
  });

  it('create delegates with the acting user and broadcasts updates', async () => {
    const config = { id: 'cfg-1' };
    service.create.mockResolvedValue(config);
    const dto = { itemName: 'Dues', amount: 100 };

    const result = await controller.create(dto, req);

    expect(service.create).toHaveBeenCalledWith(dto, req.user);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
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

  it('update delegates and broadcasts updates', async () => {
    service.update.mockResolvedValue({ id: 'cfg-1' });
    const dto = { amount: 120 };

    await controller.update('2025/2026', 'Dues', dto, req);

    expect(service.update).toHaveBeenCalledWith(
      '2025/2026',
      'Dues',
      dto,
      req.user,
    );
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
  });

  it('remove delegates and broadcasts updates', async () => {
    service.remove.mockResolvedValue(undefined);

    await controller.remove('2025/2026', 'Dues', req);

    expect(service.remove).toHaveBeenCalledWith('2025/2026', 'Dues', req.user);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
  });
});
