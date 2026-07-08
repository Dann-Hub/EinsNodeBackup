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
}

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
