import { NotFoundException } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ActiveUserPayload } from '../common/types/active-user.type';

describe('SettingsService', () => {
  let service: SettingsService;
  let prisma: {
    systemSetting: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      upsert: jest.Mock;
    };
  };
  let auditLogs: { createLog: jest.Mock };

  const activeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
  } as ActiveUserPayload;

  beforeEach(() => {
    prisma = {
      systemSetting: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    service = new SettingsService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
    );
  });

  describe('get', () => {
    it('throws NotFound for an unknown key', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);

      await expect(service.get('missing_key')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns the setting when it exists', async () => {
      const setting = { key: 'org_name', value: 'EinsNode' };
      prisma.systemSetting.findUnique.mockResolvedValue(setting);

      await expect(service.get('org_name')).resolves.toBe(setting);
    });
  });

  describe('getValue', () => {
    it('returns null instead of throwing for a missing key', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);

      await expect(service.getValue('missing_key')).resolves.toBeNull();
    });

    it('returns just the value for an existing key', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue({
        key: 'org_name',
        value: 'EinsNode',
      });

      await expect(service.getValue('org_name')).resolves.toBe('EinsNode');
    });
  });

  describe('update', () => {
    it('upserts the setting and audits the change with the acting user', async () => {
      const updated = { key: 'org_name', value: 'New Name' };
      prisma.systemSetting.upsert.mockResolvedValue(updated);

      const result = await service.update(
        { key: 'org_name', value: 'New Name' },
        activeUser,
      );

      expect(result).toBe(updated);
      expect(prisma.systemSetting.upsert).toHaveBeenCalledWith({
        where: { key: 'org_name' },
        update: { value: 'New Name' },
        create: { key: 'org_name', value: 'New Name' },
      });
      expect(auditLogs.createLog).toHaveBeenCalledWith(
        'UPDATE',
        'SETTING',
        activeUser,
        'org_name',
        expect.stringContaining('org_name'),
      );
    });
  });
});
