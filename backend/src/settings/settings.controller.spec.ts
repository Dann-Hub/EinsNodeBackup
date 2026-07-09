import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { AuthRequest } from '../users/users.controller';

describe('SettingsController', () => {
  let controller: SettingsController;
  let service: { getAll: jest.Mock; get: jest.Mock; update: jest.Mock };

  const req = {
    user: { id: 'admin-1', email: 'admin@example.com' },
  } as unknown as AuthRequest;

  beforeEach(() => {
    service = { getAll: jest.fn(), get: jest.fn(), update: jest.fn() };
    controller = new SettingsController(service as unknown as SettingsService);
  });

  it('getAll returns every setting', async () => {
    const settings = [{ key: 'org_name', value: 'EinsNode' }];
    service.getAll.mockResolvedValue(settings);

    await expect(controller.getAll()).resolves.toBe(settings);
  });

  it('getOne fetches by key', async () => {
    service.get.mockResolvedValue({ key: 'org_name' });

    await controller.getOne('org_name');

    expect(service.get).toHaveBeenCalledWith('org_name');
  });

  it('update passes the acting user through for auditing', async () => {
    const dto = { key: 'org_name', value: 'New Name' };
    service.update.mockResolvedValue(dto);

    await controller.update(dto, req);

    expect(service.update).toHaveBeenCalledWith(dto, req.user);
  });
});
