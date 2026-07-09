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
  const storage = new Storage();
  await storage.bucket(bucketName).upload(source, {
    destination,
    resumable: false,
    metadata: { contentType: 'image/jpeg' },
  });

  return `https://storage.googleapis.com/${bucketName}/${destination}`;
}

async function main() {
  console.log('🌱 Starting database seed...');

  // 1. Seed Positions
  const positions = [
    'President',
    'Vice President',
    'General Secretary',
    'Financial Secretary',
    'Women Commissioner',
    'Organizer',
    'Public Relations Officer',
    'Member',
  ];
  for (const title of positions) {
    await prisma.position.upsert({
      where: { title },
      update: {},
      create: { title },
    });
  }

  // 3. Seed System Settings
  const settings = [
    { key: 'ASSOCIATION_NAME', value: 'EINS ASSOCIATION' },
    { key: 'ADDRESS', value: 'Sunyani, Ghana' },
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

  // 4. Seed Super Admin
  const hashedPassword = await bcrypt.hash('Admin123!', 10);
  await prisma.user.upsert({
    where: { email: 'admin@einsnode.com' },
    update: { password: hashedPassword },
    create: {
      email: 'admin@einsnode.com',
      password: hashedPassword,
      userName: 'System Administrator',
      role: UserRole.SUPER_ADMIN,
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
        'GESA is accepting scholarship applications for the 2026/27 academic year. Eligible students should apply through the portal.',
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
      venue: 'GESA Head Office, Accra',
      startDate: new Date('2026-10-21'),
    },
    {
      title: 'Industry Career Fair',
      venue: 'UENR Sunyani Campus',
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
