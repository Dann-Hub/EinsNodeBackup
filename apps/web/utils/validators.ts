
export const validateIdentifier = (id: string): { isValid: boolean; type: 'INDEX' | 'REF' | null; error?: string } => {
    const cleaned = id.toUpperCase().trim();

    // Reference Number: UA + 7 digits = 9 chars total
    const refRegex = /^UA\d{7}$/;
    // Index Number: (UEB or UED) + 7 digits = 10 chars total
    const indexRegex = /^UE[BD]\d{7}$/;

    if (refRegex.test(cleaned)) return { isValid: true, type: 'REF' };
    if (indexRegex.test(cleaned)) return { isValid: true, type: 'INDEX' };

    return {
        isValid: false,
        type: null,
        error: "Invalid format. (e.g., UA0000000 or UEB0000000)"
    };
};