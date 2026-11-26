-- Nonprofit verification + admin area (2026-11-25)
-- Safe to run more than once.

BEGIN;

-- Admins: only accounts with this flag can use the Admin area
ALTER TABLE U_Users ADD COLUMN IF NOT EXISTS U_IsAdmin BOOLEAN NOT NULL DEFAULT FALSE;

-- Verification details for each nonprofit
ALTER TABLE UN_Nonprofits
  ADD COLUMN IF NOT EXISTS UN_Website TEXT,
  ADD COLUMN IF NOT EXISTS UN_Status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS UN_AttestedRepresentative BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS UN_EinFoundInIrs BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS UN_EmailDomainMatch BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS UN_DocumentPath TEXT,
  ADD COLUMN IF NOT EXISTS UN_DocumentOriginalName TEXT,
  ADD COLUMN IF NOT EXISTS UN_SubmittedAt TIMESTAMP,
  ADD COLUMN IF NOT EXISTS UN_ReviewedAt TIMESTAMP,
  ADD COLUMN IF NOT EXISTS UN_ReviewedBy INTEGER,
  ADD COLUMN IF NOT EXISTS UN_ReviewNote TEXT,
  ADD COLUMN IF NOT EXISTS UN_LastIrsCheck TIMESTAMP;

-- Allowed statuses: pending (waiting for admin), approved (on the map),
-- rejected (admin said no), needs_review (monthly IRS re-check could not find it)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'un_nonprofits_status_check') THEN
    ALTER TABLE UN_Nonprofits ADD CONSTRAINT un_nonprofits_status_check
      CHECK (UN_Status IN ('pending', 'approved', 'rejected', 'needs_review'));
  END IF;
END $$;

COMMIT;
