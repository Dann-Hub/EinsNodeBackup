import { PrismaClient, UserRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { Storage } from '@google-cloud/storage';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';
import 'dotenv/config';

// 1. Re-initialize the adapter (Required for your project configuration)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);

// 2. Initialize Prisma with the adapter options
const prisma = new PrismaClient({ adapter });

// Uploads the committed demo headshot to GCS (same bucket/URL shape
// StorageService.uploadFile produces) so seeded executives have a working
// photoUrl. Uses a stable object key so re-running the seed doesn't create a
// new copy every time. Skips silently if GCS isn't configured, since the
// rest of the seed is still useful without it.
async function seedProfilePhotoUrl(): Promise<string | undefined> {
  const bucketName = process.env.GCS_BUCKET_NAME;
  if (!bucketName) {
    console.warn(
      '⚠️  GCS_BUCKET_NAME not set — skipping demo profile photo seed.',
    );
    return undefined;
  }

  const source = path.join(__dirname, 'seed-assets', 'profile.jpg');
  if (!fs.existsSync(source)) return undefined;

  const destination = 'seed-demo/profile.jpg';
  const publicUrl = `https://storage.googleapis.com/${bucketName}/${destination}`;

  try {
    const storage = new Storage();
    await storage.bucket(bucketName).upload(source, {
      destination,
      resumable: false,
      metadata: { contentType: 'image/jpeg' },
    });
    return publicUrl;
  } catch (err) {
    // No Google credentials on this machine (ADC/service account). The
    // object key is stable, so if a previous run (or `gcloud storage cp`)
    // already uploaded it, the URL still works — check and reuse it.
    const head = await fetch(publicUrl, { method: 'HEAD' }).catch(() => null);
    if (head?.ok) {
      console.warn(
        '⚠️  GCS upload failed (no credentials?) — reusing the existing seed photo object.',
      );
      return publicUrl;
    }
    console.warn(
      `⚠️  GCS upload failed and no existing object found — skipping demo profile photo. (${err instanceof Error ? err.message : String(err)})`,
    );
    return undefined;
  }
}

async function main() {
  console.log('🌱 Starting database seed...');

  // 1. Seed Positions with their default permission grants (from the
  // code-defined catalog in backend/src/auth/permissions.ts). Titles are
  // a student association's typical vocabulary ("Organizer", "Women
  // Commissioner") — the
  // rights map onto them. Admin can still edit any position's permissions
  // afterwards; positions with no rights (e.g. "Member") are display-only.
  const positions: { title: string; permissions: string[] }[] = [
    {
      // Everything grantable except audit-free zones: the President runs the
      // whole operation day to day.
      title: 'President',
      permissions: [
        'bills.manage',
        'payments.record',
        'payments.view',
        'payments.export',
        'reports.view',
        'audit.view',
        'members.view',
        'members.manage',
        'announcements.create',
        'announcements.publish',
        'events.manage',
        'opportunities.manage',
        'gallery.manage',
        'spotlights.manage',
        // The president appoints/removes executives, but never into positions
        // that themselves carry appointment power — that stays staff-only.
        'executives.appoint',
        // Read-only: creating/updating payment accounts stays admin-only.
        'payment-accounts.view',
      ],
    },
    {
      // Same as President minus bills.manage, payments.export, audit.view,
      // executives.appoint, and payment-accounts.view
      title: 'Vice President',
      permissions: [
        'payments.record',
        'payments.view',
        'reports.view',
        'members.view',
        'members.manage',
        'announcements.create',
        'announcements.publish',
        'events.manage',
        'opportunities.manage',
        'gallery.manage',
        'spotlights.manage',
      ],
    },
    {
      // Keeper of records and public-site content
      title: 'General Secretary',
      permissions: [
        'members.view',
        'members.manage',
        'announcements.create',
        'announcements.publish',
        'opportunities.manage',
        'gallery.manage',
        'spotlights.manage',
      ],
    },
    {
      title: 'Financial Secretary',
      permissions: [
        'bills.manage',
        'payments.record',
        'payments.view',
        'payments.export',
        'reports.view',
      ],
    },
    {
      // Treasurer: records and views money but doesn't set bills
      title: 'Treasurer',
      permissions: ['payments.record', 'payments.view', 'reports.view'],
    },
    {
      title: 'Women Commissioner',
      permissions: ['members.view', 'announcements.create'],
    },
    {
      // Organizing Secretary duties
      title: 'Organizer',
      permissions: ['events.manage', 'members.view'],
    },
    {
      // PRO duties: all outward-facing content
      title: 'Public Relations Officer',
      permissions: [
        'announcements.create',
        'announcements.publish',
        'events.manage',
        'opportunities.manage',
        'gallery.manage',
        'spotlights.manage',
      ],
    },
    { title: 'Member', permissions: [] },
  ];
  for (const { title, permissions } of positions) {
    await prisma.position.upsert({
      where: { title },
      update: { permissions },
      create: { title, permissions },
    });
  }

  // 3. Seed System Settings
  const settings = [
    { key: 'ASSOCIATION_NAME', value: 'EINS ASSOCIATION' },
    { key: 'ADDRESS', value: '' },
    { key: 'PHONE', value: '+233 XX XXX XXXX' },
    { key: 'EMAIL', value: 'info@eins.org' },
    { key: 'WEBSITE', value: 'www.eins.org' },
    { key: 'CURRENT_ACADEMIC_YEAR', value: '2025/2026' },
    { key: 'RECEIPT_PREFIX', value: 'EINS' },
    // Backing values for the public homepage stats strip (GET /home/stats)
    { key: 'CHAPTER_COUNT', value: '16' },
    { key: 'FOUNDING_YEAR', value: '1958' },
  ];

  for (const setting of settings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: { value: setting.value },
      create: { key: setting.key, value: setting.value },
    });
  }

  // 3b. Seed a starter programme picklist (Settings → Programmes).
  //
  // Deliberately generic: this is association-specific vocabulary, so the
  // point of these rows is to show an admin the shape of the list, not to
  // ship one association's degrees to everybody. An association replaces
  // them; one that doesn't classify members this way deletes them and the
  // member forms fall back to a free-text field.
  const programmes = [
    { name: 'Programme A', department: 'Department 1' },
    { name: 'Programme B', department: 'Department 1' },
    { name: 'Programme C', department: 'Department 2' },
  ];

  for (const [index, programme] of programmes.entries()) {
    await prisma.programme.upsert({
      where: { name: programme.name },
      update: {},
      create: { ...programme, sortOrder: index },
    });
  }

  // 4. Seed Admin (SUPER_ADMIN was collapsed into ADMIN)
  const hashedPassword = await bcrypt.hash('Admin123!', 10);
  await prisma.user.upsert({
    where: { email: 'admin@einsnode.com' },
    update: { password: hashedPassword, role: UserRole.ADMIN },
    create: {
      email: 'admin@einsnode.com',
      password: hashedPassword,
      userName: 'System Administrator',
      role: UserRole.ADMIN,
    },
  });

  // 5. Seed Announcements (public homepage: GET /announcements/published)
  const announcements = [
    {
      title: 'AGM registration now open for all chartered members',
      content:
        'Registration for the 2026 Annual General Meeting is now open. Members should register through the members portal before the deadline.',
    },
    {
      title: 'New CE credit requirements effective Jan 2027',
      content:
        'The board has approved updated continuing education credit requirements, effective January 2027. See the members portal for details.',
    },
    {
      title: 'Call for papers: 2026 National Symposium',
      content:
        'Submissions are now open for the 2026 National Engineering Symposium. Abstracts are due by August 1st.',
    },
    {
      title: 'Scholarship applications for the 2026/27 academic year now open',
      content:
        'The association is accepting scholarship applications for the 2026/27 academic year. Eligible members should apply through the portal.',
    },
  ];

  for (const announcement of announcements) {
    const existing = await prisma.announcement.findFirst({
      where: { title: announcement.title },
    });
    if (!existing) {
      await prisma.announcement.create({
        data: { ...announcement, published: true },
      });
    }
  }

  // 6. Seed Events (public homepage: GET /events/upcoming)
  const events = [
    {
      title: 'National Engineering Symposium',
      venue: 'Accra International Conference Centre',
      startDate: new Date('2026-08-14'),
    },
    {
      title: 'Kumasi Chapter Networking Evening',
      venue: 'KNUST Engineering Auditorium',
      startDate: new Date('2026-09-03'),
    },
    {
      title: 'Annual General Meeting',
      venue: 'Head Office',
      startDate: new Date('2026-10-21'),
    },
    {
      title: 'Industry Career Fair',
      venue: 'Main Campus',
      startDate: new Date('2026-11-05'),
    },
  ];

  for (const event of events) {
    const existing = await prisma.event.findFirst({
      where: { title: event.title },
    });
    if (!existing) {
      await prisma.event.create({ data: event });
    }
  }

  // 7. Seed a small leadership slate (public homepage: GET /executives?current=true)
  const leadership = [
    { firstName: 'Ama', lastName: 'Mensah', position: 'President' },
    { firstName: 'Kwame', lastName: 'Owusu', position: 'Vice President' },
    { firstName: 'Efua', lastName: 'Boateng', position: 'General Secretary' },
  ];

  const photoUrl = await seedProfilePhotoUrl();

  for (const [index, leader] of leadership.entries()) {
    const referenceNumber = `SEED-EXEC-${index + 1}`;
    const member = await prisma.member.upsert({
      where: { referenceNumber },
      update: { photoUrl },
      create: {
        referenceNumber,
        firstName: leader.firstName,
        lastName: leader.lastName,
        photoUrl,
      },
    });

    const position = await prisma.position.findUniqueOrThrow({
      where: { title: leader.position },
    });

    const existingExecutive = await prisma.executive.findFirst({
      where: { memberId: member.id },
    });

    if (!existingExecutive) {
      await prisma.executive.create({
        data: {
          memberId: member.id,
          positionId: position.id,
          startDate: new Date('2026-01-01'),
          isCurrent: true,
        },
      });
    }
  }

  // 8. Seed one demo login per permission tier (same spirit as the
  // admin@einsnode.com account above — documented in the README). The
  // executive's access comes from a current Treasurer term, not their role:
  // ending that term is what revokes it. The patron deliberately has NO
  // member record — patrons are staff advisors, not members, and are
  // created by admin via POST /users, never through self-registration.
  const demoAccounts: {
    indexNumber?: string;
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    position?: string;
  }[] = [
    {
      indexNumber: 'TESTEXEC01',
      email: 'testexec@example.com',
      password: 'TestExec1!',
      firstName: 'Test',
      lastName: 'Executive',
      role: UserRole.MEMBER,
      position: 'Treasurer',
    },
    {
      // Staff account: no member record on purpose
      email: 'testpatron@example.com',
      password: 'TestPat1!',
      firstName: 'Test',
      lastName: 'Patron',
      role: UserRole.PATRON,
    },
    {
      indexNumber: 'TESTMEM01',
      email: 'testmember@example.com',
      password: 'TestMem1!',
      firstName: 'Test',
      lastName: 'Member',
      role: UserRole.MEMBER,
    },
  ];

  for (const acct of demoAccounts) {
    const member = acct.indexNumber
      ? await prisma.member.upsert({
          where: { indexNumber: acct.indexNumber },
          update: {},
          create: {
            indexNumber: acct.indexNumber,
            firstName: acct.firstName,
            lastName: acct.lastName,
          },
        })
      : null;

    const demoPassword = await bcrypt.hash(acct.password, 10);
    await prisma.user.upsert({
      where: { email: acct.email },
      // memberId is set explicitly (null for staff) so re-seeding also
      // repairs accounts that were wrongly linked in the past.
      update: {
        password: demoPassword,
        role: acct.role,
        memberId: member?.id ?? null,
      },
      create: {
        email: acct.email,
        password: demoPassword,
        userName: `${acct.firstName} ${acct.lastName}`,
        role: acct.role,
        memberId: member?.id ?? null,
      },
    });

    if (acct.position && member) {
      const position = await prisma.position.findUniqueOrThrow({
        where: { title: acct.position },
      });
      const currentTerm = await prisma.executive.findFirst({
        where: { memberId: member.id, positionId: position.id, isCurrent: true },
      });
      if (!currentTerm) {
        await prisma.executive.create({
          data: {
            memberId: member.id,
            positionId: position.id,
            startDate: new Date('2026-07-01'),
            isCurrent: true,
          },
        });
      }
    }
  }

  console.log('✅ Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end(); // Ensure the pool closes to exit the script cleanly
  });
