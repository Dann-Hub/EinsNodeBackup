import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import 'dotenv/config';

// Imports every subaccount from a Paystack integration into the
// PaymentAccount table (upsert by subaccount_code, so it's re-runnable).
// The integration to pull from is chosen by the key:
//   SEED_PAYSTACK_KEY=sk_... pnpm seed:subaccounts
// falling back to PAYSTACK_SECRET_KEY from the environment/.env.

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const PAYSTACK_KEY =
  process.env.SEED_PAYSTACK_KEY ?? process.env.PAYSTACK_SECRET_KEY;

interface SubaccountSummary {
  subaccount_code: string;
}

interface SubaccountDetail {
  id: number;
  subaccount_code: string;
  business_name: string;
  description: string | null;
  settlement_bank: string;
  account_number: string;
  account_name?: string | null;
  percentage_charge: number;
  currency: string;
  is_verified: boolean;
  active: boolean | number;
  bank?: number;
  domain?: string;
  product?: string;
  integration?: number;
  settlement_schedule?: string;
  managed_by_integration?: number;
  migrate?: boolean;
  [key: string]: unknown;
}

async function paystack<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.paystack.co${path}`, {
    headers: { Authorization: `Bearer ${PAYSTACK_KEY}` },
  });
  const body = (await res.json()) as {
    status: boolean;
    message: string;
    data: T;
  };
  if (!res.ok || !body.status) {
    throw new Error(`Paystack ${path} failed: HTTP ${res.status} ${body.message}`);
  }
  return body.data;
}

async function listAllSubaccountCodes(): Promise<string[]> {
  const codes: string[] = [];
  for (let page = 1; ; page++) {
    const batch = await paystack<SubaccountSummary[]>(
      `/subaccount?perPage=100&page=${page}`,
    );
    codes.push(...batch.map((s) => s.subaccount_code));
    if (batch.length < 100) break;
  }
  return codes;
}

async function bankNameMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const type of ['mobile_money', 'ghipss']) {
    const banks = await paystack<{ code: string; name: string }[]>(
      `/bank?country=ghana&type=${type}&currency=GHS`,
    );
    for (const bank of banks) map.set(bank.code, bank.name);
  }
  return map;
}

async function main() {
  if (!PAYSTACK_KEY) {
    throw new Error('Set SEED_PAYSTACK_KEY or PAYSTACK_SECRET_KEY.');
  }

  const [codes, bankNames] = await Promise.all([
    listAllSubaccountCodes(),
    bankNameMap(),
  ]);
  console.log(`Found ${codes.length} subaccount(s) on the integration.`);

  let imported = 0;
  let skipped = 0;
  for (const code of codes) {
    // The list endpoint returns a slim shape; only the detail endpoint
    // carries domain/integration/settlement_schedule/account_name.
    const d = await paystack<SubaccountDetail>(`/subaccount/${code}`);

    const data = {
      businessName: d.business_name,
      description: d.description,
      settlementBank: d.settlement_bank,
      bankName: bankNames.get(d.settlement_bank) ?? d.settlement_bank,
      accountNumber: d.account_number,
      accountName: d.account_name ?? d.business_name,
      percentageCharge: d.percentage_charge,
      currency: d.currency,
      isVerified: d.is_verified,
      isActive: d.active === true || d.active === 1,
      paystackId: d.id,
      bankId: d.bank ?? null,
      domain: d.domain ?? null,
      product: d.product ?? null,
      integrationId: d.integration ?? null,
      settlementSchedule: d.settlement_schedule ?? null,
      managedByIntegration: d.managed_by_integration ?? null,
      migrated: d.migrate ?? null,
      metadata: d as unknown as Prisma.InputJsonValue,
    };

    try {
      await prisma.paymentAccount.upsert({
        where: { subaccountCode: d.subaccount_code },
        update: data,
        create: { subaccountCode: d.subaccount_code, ...data },
      });
      imported++;
      console.log(`✓ ${d.subaccount_code} (${d.business_name})`);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        // A different subaccount already occupies this
        // (settlementBank, accountNumber, currency) slot locally.
        skipped++;
        console.warn(
          `⚠ ${d.subaccount_code} (${d.business_name}) skipped: ${d.settlement_bank} ${d.account_number} ${d.currency} already belongs to another payment account.`,
        );
      } else {
        throw error;
      }
    }
  }

  console.log(`Done: ${imported} imported/updated, ${skipped} skipped.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
