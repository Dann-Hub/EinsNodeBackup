import { UsersController, AuthRequest } from './users.controller';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';

describe('UsersController', () => {
  let controller: UsersController;
  let service: {
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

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
    controller = new UsersController(service as unknown as UsersService);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('findAll passes the validated query DTO through to the service', async () => {
    const result = { data: [], meta: { total: 0 } };
    service.findAll.mockResolvedValue(result);
    const query = { page: 2, limit: 10, tab: 'admins' as const };

    await expect(controller.findAll(query)).resolves.toBe(result);

    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('update delegates and notifies both the admins and the affected user', async () => {
    const updated = { id: 'u1' };
    service.update.mockResolvedValue(updated);
    const dto = { email: 'new@example.com' } as UpdateUserDto;

    const result = await controller.update('u1', dto, req);

    expect(service.update).toHaveBeenCalledWith('u1', dto, req.user, req);
    expect(result).toBe(updated);
  });

  it('remove delegates and notifies both the admins and the affected user', async () => {
    service.remove.mockResolvedValue(undefined);

    await controller.remove('u1', req);

    expect(service.remove).toHaveBeenCalledWith('u1', req.user, req);
  });
});
