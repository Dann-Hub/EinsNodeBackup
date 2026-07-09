import { UsersController, AuthRequest } from './users.controller';
import { UsersService } from './users.service';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import { UpdateUserDto } from './dto/update-user.dto';

describe('UsersController', () => {
  let controller: UsersController;
  let service: {
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };
  let gateway: { emitAdminUpdate: jest.Mock; emitUserUpdate: jest.Mock };

  const req = {
    user: { id: 'admin-1', email: 'admin@example.com' },
  } as unknown as AuthRequest;

  beforeEach(() => {
    service = {
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };
    gateway = { emitAdminUpdate: jest.fn(), emitUserUpdate: jest.fn() };
    controller = new UsersController(
      service as unknown as UsersService,
      gateway as unknown as DashboardGateway,
    );
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('findAll coerces string query params to numbers', async () => {
    service.findAll.mockResolvedValue([]);

    await controller.findAll('2' as never, '10' as never);

    expect(service.findAll).toHaveBeenCalledWith(2, 10);
  });

  it('update delegates and notifies both the admins and the affected user', async () => {
    const updated = { id: 'u1' };
    service.update.mockResolvedValue(updated);
    const dto = { email: 'new@example.com' } as UpdateUserDto;

    const result = await controller.update('u1', dto, req);

    expect(service.update).toHaveBeenCalledWith('u1', dto, req.user, req);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitUserUpdate).toHaveBeenCalledWith('u1');
    expect(result).toBe(updated);
  });

  it('remove delegates and notifies both the admins and the affected user', async () => {
    service.remove.mockResolvedValue(undefined);

    await controller.remove('u1', req);

    expect(service.remove).toHaveBeenCalledWith('u1', req.user, req);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitUserUpdate).toHaveBeenCalledWith('u1');
  });
});
