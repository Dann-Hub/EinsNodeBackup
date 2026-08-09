export interface MemberUserAccount {
    role: string;
}

export interface Member {
    id?: string;
    firstName: string;
    lastName: string;
    otherNames?: string | null;
    email?: string | null;
    phone?: string | null;
    indexNumber?: string | null;
    referenceNumber?: string | null;
    department?: string | null;
    programme?: string | null;
    level?: string | number;
    memberCategory?: 'FRESHER' | 'CONTINUING' | 'ALUMNI';
    membershipStatus?: string;
    photoUrl?: string | null;
    createdAt?: string;
    user?: MemberUserAccount;
}

export interface DuesConfig {
    id: string;
    year: string;
    itemName: string;
    amount: number;
    isActive?: boolean;
    createdAt?: string;
    // Who covers online-payment charges for this bill.
    feeBearer?: 'ASSOCIATION' | 'MEMBER';
    // Backend-computed payer-facing price: equals amount, or the grossed-up
    // total (amount + commission + network fee) when the member bears fees.
    payableAmount?: number | null;
    // Academic levels ("100".."500") the bill applies to; empty/absent = all.
    levels?: string[];
}

// The price a payer is actually charged for a bill. Falls back to the bare
// amount for responses that predate payableAmount.
export const billPayable = (bill: Pick<DuesConfig, 'amount' | 'payableAmount'>) =>
    Number(bill.payableAmount ?? bill.amount);

export type PaymentStatus = 'FULL' | 'PARTIAL' | 'PENDING';

export interface Payment {
    id: string;
    memberId?: string;
    amount: number;
    academicYear: string;
    paymentType: string;
    paymentMethod?: string;
    paymentStatus: PaymentStatus;
    paymentChannel?: string;
    purpose?: string;
    receiptNumber?: string | null;
    transactionReference?: string | null;
    paymentDate: string;
    createdAt?: string;
}

export interface AuditLogEntry {
    id: string;
    action: string;
    entity?: string;
    description?: string;
    createdAt: string;
}
