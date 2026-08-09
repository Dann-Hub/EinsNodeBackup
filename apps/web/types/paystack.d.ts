export {};

declare global {
    interface PaystackPopHandlers {
        onSuccess: () => void;
        onCancel: () => void;
    }

    interface PaystackPopInstance {
        resumeTransaction: (accessCode: string, handlers: PaystackPopHandlers) => void;
    }

    interface Window {
        PaystackPop: new () => PaystackPopInstance;
    }
}
