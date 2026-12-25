-- Re-evaluate automated fallback 'Other' classifications on next startup/sync
-- after recruitment cue threshold calibration (never touches manual overrides).
DELETE FROM recruitment_classifications
WHERE method = 'fallback'
  AND primary_category = 'Other'
  AND is_manual_override = 0;
