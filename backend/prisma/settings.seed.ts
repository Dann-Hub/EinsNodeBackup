import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  await prisma.systemSetting.createMany({
    data: [
      {
        key: 'ASSOCIATION_NAME',
        value: 'EINS ASSOCIATION',
      },

      {
        key: 'ADDRESS',
        value: 'Sunyani, Ghana',
      },

      {
        key: 'PHONE',
        value: '+233 XX XXX XXXX',
      },

      {
        key: 'EMAIL',
        value: 'info@eins.org',
      },

      {
        key: 'WEBSITE',
        value: 'www.eins.org',
      },

      {
        key: 'CURRENT_ACADEMIC_YEAR',
        value: '2025/2026',
      },

      {
        key: 'RECEIPT_PREFIX',
        value: 'EINS',
      },
    ],

    skipDuplicates: true,
  });

  console.log('Settings seeded successfully');
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
