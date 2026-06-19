import { PrismaClient, UserRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';
import 'dotenv/config';

// 1. Set up the PostgreSQL connection pool
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// 2. Initialize the Prisma PostgreSQL adapter
const adapter = new PrismaPg(pool);

// 3. Construct the client using the adapter
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Seeding database...');

  // 1. Seed Positions
  const positions = ['President', 'Vice President', 'Secretary', 'Treasurer'];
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
    update: {},
    create: {
      email: 'admin@einsnode.com',
      password: hashedPassword,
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
  });
