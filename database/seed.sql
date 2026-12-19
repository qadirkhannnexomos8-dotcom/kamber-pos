-- Minimal bootstrap records for a new database. No customers, bills,
-- payments, cash closings, or audit events are seeded.
-- Rates, units, and stock are configuration values for the owner to set.
-- Run schema.sql first. Conflict-safe inserts make this file safe to re-run.

BEGIN;

INSERT INTO users (full_name, role, pin_or_auth_ref)
SELECT 'Owner', 'owner', 'configure-owner-auth-ref'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'owner')
ON CONFLICT (pin_or_auth_ref) DO NOTHING;

INSERT INTO users (full_name, role, pin_or_auth_ref)
SELECT 'Staff', 'staff', 'configure-staff-auth-ref'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'staff')
ON CONFLICT (pin_or_auth_ref) DO NOTHING;

INSERT INTO products (
    name_en, name_ur, name_sd, default_unit, owner_locked_rate,
    is_rate_locked, stock_qty, low_stock_threshold, sort_order
)
VALUES
    ('Cement', 'سیمنٹ', 'سيمينٽ', 'bag', 0.00, FALSE, 0.00, 0.00, 1),
    ('Bajri', 'بجری', 'بجري', 'ton', 0.00, FALSE, 0.00, 0.00, 2),
    ('Reti', 'ریت', 'ريت', 'ton', 0.00, FALSE, 0.00, 0.00, 3),
    ('Other (Configurable)', 'دیگر (قابلِ ترتیب)', 'ٻيو (ترتيب لائق)', 'unit', 0.00, FALSE, 0.00, 0.00, 4)
ON CONFLICT (name_en) DO NOTHING;

COMMIT;
