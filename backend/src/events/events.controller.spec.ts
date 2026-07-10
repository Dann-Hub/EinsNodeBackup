import { BadRequestException } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { DashboardGateway } from '../dashboard/dashboard.gateway';
import { AuthRequest } from '../users/users.controller';

describe('EventsController', () => {
  let controller: EventsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    getUpcoming: jest.Mock;
    getPast: jest.Mock;
    getStats: jest.Mock;
    uploadThumbnail: jest.Mock;
  };
  let gateway: { emitAdminUpdate: jest.Mock; emitGlobalUpdate: jest.Mock };

  const req = {
    user: { id: 'admin-1', email: 'admin@example.com' },
  } as unknown as AuthRequest;

  const event = {
    id: 'event-1',
    title: 'General Meeting',
    startDate: new Date('2026-08-01T10:00:00.000Z'),
  };

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      getUpcoming: jest.fn(),
      getPast: jest.fn(),
      getStats: jest.fn(),
      uploadThumbnail: jest.fn(),
    };
    gateway = { emitAdminUpdate: jest.fn(), emitGlobalUpdate: jest.fn() };
    controller = new EventsController(
      service as unknown as EventsService,
      gateway as unknown as DashboardGateway,
    );
  });

  it('create delegates with the acting user and broadcasts updates', async () => {
    const dto = { title: 'General Meeting', startDate: '2026-08-01' };
    service.create.mockResolvedValue(event);

    const result = await controller.create(dto, req);

    expect(service.create).toHaveBeenCalledWith(dto, req.user);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
    expect(result).toBe(event);
  });

  it('findAll delegates to the service', async () => {
    service.findAll.mockResolvedValue([event]);

    await expect(controller.findAll()).resolves.toEqual([event]);
    expect(service.findAll).toHaveBeenCalled();
    expect(gateway.emitAdminUpdate).not.toHaveBeenCalled();
  });

  it('getUpcoming delegates to the service', async () => {
    service.getUpcoming.mockResolvedValue([event]);

    await expect(controller.getUpcoming()).resolves.toEqual([event]);
    expect(service.getUpcoming).toHaveBeenCalled();
  });

  it('getPast delegates to the service', async () => {
    service.getPast.mockResolvedValue([event]);

    await expect(controller.getPast()).resolves.toEqual([event]);
    expect(service.getPast).toHaveBeenCalled();
  });

  it('getStats delegates to the service', async () => {
    const stats = {
      totalEvents: 3,
      upcomingEvents: 1,
      pastEvents: 2,
      thisMonthEvents: 1,
    };
    service.getStats.mockResolvedValue(stats);

    await expect(controller.getStats()).resolves.toEqual(stats);
    expect(service.getStats).toHaveBeenCalled();
  });

  it('findOne delegates to the service', async () => {
    service.findOne.mockResolvedValue(event);

    await expect(controller.findOne('event-1')).resolves.toBe(event);
    expect(service.findOne).toHaveBeenCalledWith('event-1');
  });

  it('update delegates with the acting user and broadcasts updates', async () => {
    const dto = { title: 'Updated' };
    const updated = { ...event, ...dto };
    service.update.mockResolvedValue(updated);

    const result = await controller.update('event-1', dto, req);

    expect(service.update).toHaveBeenCalledWith('event-1', dto, req.user);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
    expect(result).toBe(updated);
  });

  it('remove delegates with the acting user and broadcasts updates', async () => {
    service.remove.mockResolvedValue(event);

    const result = await controller.remove('event-1', req);

    expect(service.remove).toHaveBeenCalledWith('event-1', req.user);
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
    expect(result).toBe(event);
  });

  it('uploadThumbnail delegates with the acting user and broadcasts updates', async () => {
    const file = { originalname: 'banner.png' } as Express.Multer.File;
    const updated = { ...event, thumbnailUrl: 'https://cdn/event.png' };
    service.uploadThumbnail.mockResolvedValue(updated);

    const result = await controller.uploadThumbnail('event-1', file, req);

    expect(service.uploadThumbnail).toHaveBeenCalledWith(
      'event-1',
      file,
      req.user,
    );
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
    expect(result).toBe(updated);
  });

  it('uploadThumbnail rejects when no file is attached', async () => {
    await expect(
      controller.uploadThumbnail(
        'event-1',
        undefined as unknown as Express.Multer.File,
        req,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(service.uploadThumbnail).not.toHaveBeenCalled();
    expect(gateway.emitAdminUpdate).not.toHaveBeenCalled();
  });

  it('does not broadcast when the service create rejects', async () => {
    service.create.mockRejectedValue(new Error('boom'));

    await expect(
      controller.create({ title: 'x', startDate: '2026-08-01' }, req),
    ).rejects.toThrow('boom');
    expect(gateway.emitAdminUpdate).not.toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).not.toHaveBeenCalled();
  });
});
