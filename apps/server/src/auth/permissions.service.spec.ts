import { UserRole } from '@prisma/client';
import { PermissionsService } from './permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { PERMISSIONS } from './permissions';

describe('PermissionsService', () => {
  let service: PermissionsService;
  let prisma: { executive: { findMany: jest.Mock } };

  const memberUser = { id: 'u-exec', role: UserRole.MEMBER };

  const term = (title: string, permissions: string[]) => ({
    position: { title, permissions },
  });

  beforeEach(() => {
    prisma = { executive: { findMany: jest.fn().mockResolvedValue([]) } };
    service = new PermissionsService(prisma as unknown as PrismaService);
  });

  it('grants ADMIN the whole catalog without touching the DB', async () => {
    const access = await service.getEffectiveAccess({
      id: 'u-admin',
      role: UserRole.ADMIN,
    });

    expect(access.permissions).toEqual([...PERMISSIONS]);
    expect(prisma.executive.findMany).not.toHaveBeenCalled();
  });

  it('grants PATRON the whole catalog but nothing admin-only (the catalog IS the ceiling)', async () => {
    const access = await service.getEffectiveAccess({
      id: 'u-patron',
      role: UserRole.PATRON,
    });

    // The patron ceiling: every catalog permission, and only catalog
    // permissions — admin-only surfaces are role-gated, not in the catalog.
    expect(access.permissions).toEqual([...PERMISSIONS]);
    expect(prisma.executive.findMany).not.toHaveBeenCalled();
  });

  it('resolves a plain member (no current terms) to zero permissions', async () => {
    const access = await service.getEffectiveAccess(memberUser);

    expect(access.permissions).toEqual([]);
    expect(access.positions).toEqual([]);
  });

  it('only considers current, in-window terms (isCurrent, started, not ended)', async () => {
    await service.getEffectiveAccess(memberUser);

    const where = prisma.executive.findMany.mock.calls[0][0].where;
    expect(where.isCurrent).toBe(true);
    expect(where.startDate.lte).toBeInstanceOf(Date);
    expect(where.OR).toEqual([
      { endDate: null },
      { endDate: { gt: expect.any(Date) } },
    ]);
    // Resolution traverses User.memberId (the real FK), not Member.userId
    expect(where.member).toEqual({ user: { id: 'u-exec' } });
  });

  it('unions permissions across multiple concurrent positions', async () => {
    prisma.executive.findMany.mockResolvedValue([
      term('Financial Secretary', [
        'bills.manage',
        'payments.record',
        'payments.view',
      ]),
      term('Public Relations Officer', [
        'announcements.create',
        'announcements.publish',
        'payments.view', // overlap must dedupe
      ]),
    ]);

    const access = await service.getEffectiveAccess(memberUser);

    expect([...access.permissions].sort()).toEqual([
      'announcements.create',
      'announcements.publish',
      'bills.manage',
      'payments.record',
      'payments.view',
    ]);
    expect(access.positions).toEqual([
      'Financial Secretary',
      'Public Relations Officer',
    ]);
  });

  it('drops permission names that are not in the code-defined catalog', async () => {
    prisma.executive.findMany.mockResolvedValue([
      term('President', ['payments.view', 'users.manage', 'not-a-permission']),
    ]);

    const access = await service.getEffectiveAccess(memberUser);

    expect(access.permissions).toEqual(['payments.view']);
  });

  it('caches member resolutions until invalidated', async () => {
    prisma.executive.findMany.mockResolvedValue([
      term('Treasurer', ['payments.record']),
    ]);

    await service.getEffectiveAccess(memberUser);
    await service.getEffectiveAccess(memberUser);
    expect(prisma.executive.findMany).toHaveBeenCalledTimes(1);

    // A term ending / appointment must take effect on the next request
    service.invalidate();
    prisma.executive.findMany.mockResolvedValue([]);

    const access = await service.getEffectiveAccess(memberUser);
    expect(prisma.executive.findMany).toHaveBeenCalledTimes(2);
    expect(access.permissions).toEqual([]);
  });

  it('invalidate(userId) only drops that user', async () => {
    const other = { id: 'u-other', role: UserRole.MEMBER };
    await service.getEffectiveAccess(memberUser);
    await service.getEffectiveAccess(other);
    expect(prisma.executive.findMany).toHaveBeenCalledTimes(2);

    service.invalidate('u-exec');

    await service.getEffectiveAccess(other); // still cached
    expect(prisma.executive.findMany).toHaveBeenCalledTimes(2);
    await service.getEffectiveAccess(memberUser); // re-resolved
    expect(prisma.executive.findMany).toHaveBeenCalledTimes(3);
  });
});
