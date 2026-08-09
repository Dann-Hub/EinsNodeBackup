import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

const user: AuthUser = {
  id: 'u-1',
  email: 'admin@eins.org',
  role: UserRole.ADMIN,
  permissions: ['announcements.create', 'announcements.publish'],
  positions: [],
};
const req = {} as Request;

describe('AnnouncementsController', () => {
  let controller: AnnouncementsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    getPublished: jest.Mock;
  };

  const announcement = {
    id: 'ann-1',
    title: 'Welcome Week',
    content: 'Details inside',
    published: true,
  };

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      getPublished: jest.fn(),
    };
    controller = new AnnouncementsController(
      service as unknown as AnnouncementsService,
    );
  });

  it('create delegates to the service', async () => {
    const dto = { title: 'Welcome Week', content: 'Details inside' };
    service.create.mockResolvedValue(announcement);

    const result = await controller.create(dto, user, req);

    expect(service.create).toHaveBeenCalledWith(dto, user, req);
    expect(result).toBe(announcement);
  });

  it('findAll delegates to the service', async () => {
    service.findAll.mockResolvedValue([announcement]);

    await expect(controller.findAll()).resolves.toEqual([announcement]);
    expect(service.findAll).toHaveBeenCalled();
  });

  it('getPublished delegates to the service', async () => {
    service.getPublished.mockResolvedValue([announcement]);

    await expect(controller.getPublished()).resolves.toEqual([announcement]);
    expect(service.getPublished).toHaveBeenCalled();
  });

  it('findOne delegates to the service', async () => {
    service.findOne.mockResolvedValue(announcement);

    await expect(controller.findOne('ann-1')).resolves.toBe(announcement);
    expect(service.findOne).toHaveBeenCalledWith('ann-1');
  });

  it('update delegates to the service', async () => {
    const dto = { title: 'Updated' };
    const updated = { ...announcement, ...dto };
    service.update.mockResolvedValue(updated);

    const result = await controller.update('ann-1', dto, user, req);

    expect(service.update).toHaveBeenCalledWith('ann-1', dto, user, req);
    expect(result).toBe(updated);
  });

  it('remove delegates to the service', async () => {
    service.remove.mockResolvedValue(announcement);

    const result = await controller.remove('ann-1', user, req);

    expect(service.remove).toHaveBeenCalledWith('ann-1', user, req);
    expect(result).toBe(announcement);
  });

  it('propagates errors when the service create rejects', async () => {
    service.create.mockRejectedValue(new Error('boom'));

    await expect(
      controller.create({ title: 'x', content: 'y' }, user, req),
    ).rejects.toThrow('boom');
  });
});
