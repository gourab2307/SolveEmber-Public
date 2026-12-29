-- Optional follow-up for the C++ submission database. Apply separately after review.
-- Existing language values are preserved; new inserts that omit language default to cpp.
ALTER TABLE submissions
  ALTER COLUMN language SET DEFAULT 'cpp';
