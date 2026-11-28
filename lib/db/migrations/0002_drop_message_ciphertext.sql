-- 0002: run after 0001 is applied, content is backfilled for every row, and
-- the plaintext-writing code is deployed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM tutor_messages WHERE content IS NULL) THEN
    RAISE EXCEPTION 'tutor_messages has rows without content; backfill first';
  END IF;
END $$;

ALTER TABLE tutor_messages ALTER COLUMN content SET NOT NULL;
ALTER TABLE tutor_messages DROP COLUMN IF EXISTS ciphertext_b64;
ALTER TABLE tutor_messages DROP COLUMN IF EXISTS nonce_b64;
