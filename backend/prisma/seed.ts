import { PrismaClient, UserRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';
import 'dotenv/config';

// 1. Re-initialize the adapter (Required for your project configuration)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);

// 2. Initialize Prisma with the adapter options
const prisma = new PrismaClient({ adapter });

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

  // 2. Seed Academic Year
  await prisma.academicYear.upsert({
    where: { name: '2025/2026' },
    update: {},
    create: { name: '2025/2026', isActive: true },
  });

  // 3. Seed System Settings
  const settings = [
    { key: 'ASSOCIATION_NAME', value: 'EINS ASSOCIATION' },
    { key: 'ADDRESS', value: 'Sunyani, Ghana' },
    { key: 'PHONE', value: '+233 XX XXX XXXX' },
    { key: 'EMAIL', value: 'info@eins.org' },
    { key: 'WEBSITE', value: 'www.eins.org' },
    { key: 'CURRENT_ACADEMIC_YEAR', value: '2025/2026' },
    { key: 'RECEIPT_PREFIX', value: 'EINS' },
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
