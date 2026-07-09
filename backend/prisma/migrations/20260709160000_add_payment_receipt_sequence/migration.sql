-- Atomic sequence for the numeric portion of payment receipt numbers.
-- Previously the numeric part came from `tx.payment.count()` read at insert
-- time, which is not atomic: two concurrent inserts can read the same count
-- and mint colliding receipt numbers, tripping the unique constraint on
-- Payment.receiptNumber. nextval() is guaranteed collision-free even under
-- concurrent, overlapping transactions.
CREATE SEQUENCE IF NOT EXISTS "payment_receipt_seq";

-- Seed the sequence so newly issued numbers continue roughly where the old
-- count-based numbering left off, instead of restarting from 1.
SELECT setval('payment_receipt_seq', (SELECT GREATEST(COUNT(*), 1) FROM "Payment"), true);
