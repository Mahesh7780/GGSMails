-- V050: Clean up recruitment applications and candidates orphaned by prior account deletions.
-- Preserves manually created candidates/applications (where latest_email_id IS NULL).
DELETE FROM candidate_applications
WHERE account_id IS NULL
  AND latest_email_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM emails e WHERE e.id = candidate_applications.latest_email_id
  )
  AND NOT EXISTS (
      SELECT 1 FROM candidate_email_links l WHERE l.application_id = candidate_applications.id
  );

DELETE FROM candidates
WHERE NOT EXISTS (SELECT 1 FROM candidate_email_links l WHERE l.candidate_id = candidates.id)
  AND NOT EXISTS (SELECT 1 FROM candidate_applications a WHERE a.candidate_id = candidates.id);
