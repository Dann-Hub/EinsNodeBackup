-- A Paystack reference may be recorded at most once: webhook deliveries
-- retry, and the browser-callback confirmation can race the webhook.
-- (Postgres unique indexes ignore NULLs, so manual payments are unaffected.)
CREATE UNIQUE INDEX "Payment_transactionId_key" ON "Payment"("transactionId");
