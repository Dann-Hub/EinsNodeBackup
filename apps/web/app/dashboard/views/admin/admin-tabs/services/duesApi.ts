import axios from 'axios';

const api = axios.create({
    // Ensure this matches your backend port and prefix
    baseURL: process.env.NEXT_PUBLIC_BACKEND_API_URL,
    withCredentials: true
});

// Add Interceptors to attach the JWT token
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token'); // or wherever you store it
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

export interface BillPayload {
    itemName: string;
    amount: number;
    levels?: string[];               // empty = applies to all levels
    paymentAccountId: string; // required — every bill settles into a payment account
    // Who covers online-payment charges: ASSOCIATION (fees come out of the
    // amount) or MEMBER (payer's total is grossed up above the amount).
    feeBearer?: 'ASSOCIATION' | 'MEMBER';
    // Multi-account settlement: 2+ accounts, shares (% of the association's
    // net) summing to 100. null on update clears the split back to a
    // single-account bill; undefined leaves it unchanged.
    splitAccounts?: { paymentAccountId: string; sharePercent: number }[] | null;
}

export const duesApi = {
    // Get all configs
    findAll: (params?: { search?: string; year?: string; isActive?: boolean }) =>
        api.get('/dues-config', { params }).then(res => res.data),

    // Create new (Year is handled by backend automatically)
    create: (data: BillPayload) =>
        api.post('/dues-config', data).then(res => res.data),

    // Update using composite key
    update: (year: string, oldItemName: string, data: Partial<BillPayload>) => {
        const encodedYear = encodeURIComponent(year);
        const encodedName = encodeURIComponent(oldItemName);
        return api.patch(`/dues-config/${encodedYear}/${encodedName}`, data).then(res => res.data);
    },

    // Delete using composite key
    remove: (year: string, itemName: string) => {
        const encodedYear = encodeURIComponent(year);
        const encodedName = encodeURIComponent(itemName);
        return api.delete(`/dues-config/${encodedYear}/${encodedName}`);
    },

    // Activate all items for a specific year
    activateYear: (year: string) => {
        const encodedYear = encodeURIComponent(year);
        return api.patch(`/dues-config/${encodedYear}/activate`).then(res => res.data);
    },

    getActiveYear: () => api.get('/academic-years/active').then(res => res.data),

    // Active payment accounts (labels only) for the collection-account select
    getPaymentAccountOptions: () =>
        api.get('/payment-accounts/options').then(res => res.data),
};