import { BadRequestException } from '@nestjs/common';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';
import { AuthRequest } from '../users/users.controller';
import { CreateMemberDto } from './dto/create-member.dto';

describe('MembersController', () => {
  let controller: MembersController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    findOneForRequest: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    getPaymentHistory: jest.Mock;
    findMemberByUserId: jest.Mock;
    processBulkUpload: jest.Mock;
    uploadPhoto: jest.Mock;
  };

  const req = {
    user: { id: 'admin-1', email: 'admin@example.com' },
  } as unknown as AuthRequest;

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      findOneForRequest: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      getPaymentHistory: jest.fn(),
      findMemberByUserId: jest.fn(),
      processBulkUpload: jest.fn(),
      uploadPhoto: jest.fn(),
    };
    controller = new MembersController(service as unknown as MembersService);
  });

  it('create passes the dto, acting user and request to the service', async () => {
    const dto = { firstName: 'Ama' } as CreateMemberDto;
    await controller.create(dto, req);

    expect(service.create).toHaveBeenCalledWith(dto, req.user, req);
  });

  describe('findOne (public route)', () => {
    it('passes the caller through when a token was supplied (service resolves permissions)', async () => {
      service.findOneForRequest.mockResolvedValue({ id: 'm1' });

      const caller = {
        id: 'u1',
        email: 'admin@example.com',
        role: 'ADMIN',
      } as never;
      await controller.findOne('UE123456', caller);

      expect(service.findOneForRequest).toHaveBeenCalledWith(
        'UE123456',
        caller,
      );
    });

    it('passes null for anonymous callers', async () => {
      service.findOneForRequest.mockResolvedValue({ id: 'm1' });

      await controller.findOne('UE123456', null);

      expect(service.findOneForRequest).toHaveBeenCalledWith('UE123456', null);
    });
  });

  it('getMyProfile resolves the member linked to the authenticated user', async () => {
    service.findMemberByUserId.mockResolvedValue({ id: 'm1' });

    const result = await controller.getMyProfile(req);

    expect(service.findMemberByUserId).toHaveBeenCalledWith('admin-1');
    expect(result).toEqual({ id: 'm1' });
  });

  describe('bulkUploadMembers', () => {
    const excelFile = (overrides: Partial<Express.Multer.File> = {}) =>
      ({
        mimetype:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        originalname: 'members.xlsx',
        buffer: Buffer.from(''),
        ...overrides,
      }) as Express.Multer.File;

    it('rejects a request with no file attached', async () => {
      await expect(
        controller.bulkUploadMembers(
          undefined as unknown as Express.Multer.File,
          req,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects non-Excel files', async () => {
      await expect(
        controller.bulkUploadMembers(
          excelFile({ mimetype: 'application/pdf', originalname: 'x.pdf' }),
          req,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(service.processBulkUpload).not.toHaveBeenCalled();
    });

    it('accepts a valid Excel file and delegates', async () => {
      service.processBulkUpload.mockResolvedValue({ message: 'done' });
      const file = excelFile();

      const result = await controller.bulkUploadMembers(file, req);

      expect(service.processBulkUpload).toHaveBeenCalledWith(
        file,
        req.user,
        req,
      );
      expect(result).toEqual({ message: 'done' });
    });
  });

  describe('uploadPhoto', () => {
    it('rejects a request with no file', async () => {
      await expect(
        controller.uploadPhoto(
          'UE123456',
          undefined as unknown as Express.Multer.File,
          req,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('passes the raw file to the service for upload to GCS', async () => {
      service.uploadPhoto.mockResolvedValue({ id: 'm1' });
      const file = { filename: '123-photo.jpg' } as Express.Multer.File;

      await controller.uploadPhoto('UE123456', file, req);

      expect(service.uploadPhoto).toHaveBeenCalledWith(
        'UE123456',
        file,
        req.user,
        req,
      );
    });
  });
});
