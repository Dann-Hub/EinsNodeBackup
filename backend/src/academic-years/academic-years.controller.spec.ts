import { AcademicYearsController } from './academic-years.controller';
import { AcademicYearsService } from './academic-years.service';

describe('AcademicYearsController', () => {
  let controller: AcademicYearsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    getActive: jest.Mock;
    activate: jest.Mock;
  };

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      getActive: jest.fn(),
      activate: jest.fn(),
    };
    controller = new AcademicYearsController(
      service as unknown as AcademicYearsService,
    );
  });

  it('create returns the new year', async () => {
    const year = { id: 'y1', name: '2026/2027' };
    service.create.mockResolvedValue(year);

    const result = await controller.create({ name: '2026/2027' });

    expect(service.create).toHaveBeenCalledWith({ name: '2026/2027' });
    expect(result).toBe(year);
  });

  it('activate returns the activated year', async () => {
    const year = { id: 'y1', isActive: true };
    service.activate.mockResolvedValue(year);

    const result = await controller.activate('y1');

    expect(service.activate).toHaveBeenCalledWith('y1');
    expect(result).toBe(year);
  });

  it('getActive delegates to the service', () => {
    void controller.getActive();
    expect(service.getActive).toHaveBeenCalled();
  });
});
