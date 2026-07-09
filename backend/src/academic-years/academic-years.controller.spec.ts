import { AcademicYearsController } from './academic-years.controller';
import { AcademicYearsService } from './academic-years.service';
import { DashboardGateway } from '../dashboard/dashboard.gateway';

describe('AcademicYearsController', () => {
  let controller: AcademicYearsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    getActive: jest.Mock;
    activate: jest.Mock;
  };
  let gateway: { emitAdminUpdate: jest.Mock; emitGlobalUpdate: jest.Mock };

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      getActive: jest.fn(),
      activate: jest.fn(),
    };
    gateway = { emitAdminUpdate: jest.fn(), emitGlobalUpdate: jest.fn() };
    controller = new AcademicYearsController(
      service as unknown as AcademicYearsService,
      gateway as unknown as DashboardGateway,
    );
  });

  it('create returns the new year and broadcasts to all clients', async () => {
    const year = { id: 'y1', userName: '2026/2027' };
    service.create.mockResolvedValue(year);

    const result = await controller.create({ name: '2026/2027' });

    expect(service.create).toHaveBeenCalledWith({ name: '2026/2027' });
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
    expect(result).toBe(year);
  });

  it('activate returns the activated year and broadcasts to all clients', async () => {
    const year = { id: 'y1', isActive: true };
    service.activate.mockResolvedValue(year);

    const result = await controller.activate('y1');

    expect(service.activate).toHaveBeenCalledWith('y1');
    expect(gateway.emitAdminUpdate).toHaveBeenCalled();
    expect(gateway.emitGlobalUpdate).toHaveBeenCalled();
    expect(result).toBe(year);
  });

  it('getActive delegates to the service', () => {
    void controller.getActive();
    expect(service.getActive).toHaveBeenCalled();
  });
});
