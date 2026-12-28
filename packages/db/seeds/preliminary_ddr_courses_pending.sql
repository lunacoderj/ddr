-- PRELIMINARY (UNVERIFIED) DDR College & Course Records
-- DO NOT run automatically against production. Run manually ONLY after owner review.
--
-- Rules enforced:
--   - DDR Hospital is NOT created as a 4th college; it is associated strictly with
--     DDR Institute of Physiotherapy as an associated hospital / clinical training facility.
--   - ALL 11 preliminary courses are inserted with verification_status = 'pending',
--     status = 'draft', and is_published = false (hidden from public website/mobile until verified!).
--   - ZERO invented durations, eligibility, affiliations, subjects, semesters, or image URLs.
--   - Internal PENDING-* codes satisfy UNIQUE(college_id, code) and are editable in Super Admin.

-- 1. Update the 3 verified college names & associate DDR Hospital with Physiotherapy
UPDATE public.colleges
SET
  name = 'DDR School of Nursing',
  short_name = 'School of Nursing',
  display_order = 1
WHERE slug = 'nursing';

UPDATE public.colleges
SET
  name = 'DDR Para Medical College',
  short_name = 'Para Medical College',
  display_order = 2
WHERE slug = 'paramedical';

UPDATE public.colleges
SET
  name = 'DDR Institute of Physiotherapy',
  short_name = 'Institute of Physiotherapy',
  associated_hospital_name = 'DDR Hospital',
  associated_hospital_description = 'Associated hospital / clinical training facility (pending verified details and uploaded photograph).',
  display_order = 3
WHERE slug = 'physiotherapy';

-- 2. Insert 11 preliminary draft courses (idempotent via ON CONFLICT DO NOTHING)
INSERT INTO public.courses (
  college_id, slug, code, title, course_category, status, verification_status, is_published, display_order
)
SELECT c.id, v.slug, v.code, v.title, v.category, 'draft', 'pending', false, v.ord
FROM (VALUES
  -- DDR School of Nursing
  ('nursing', 'gnm-nursing', 'PENDING-N-GNM', 'GNM', 'Nursing', 1),
  ('nursing', 'bsc-nursing', 'PENDING-N-BSCN', 'B.Sc. Nursing', 'Nursing', 2),

  -- DDR Para Medical College
  ('paramedical', 'bsc-mlt', 'PENDING-PM-BSCMLT', 'B.Sc. Medical Laboratory Technology', 'Paramedical', 1),
  ('paramedical', 'intermediate-mlt', 'PENDING-PM-IMLT', 'Intermediate MLT', 'Paramedical', 2),
  ('paramedical', 'gnm-paramedical', 'PENDING-PM-GNM', 'GNM', 'Paramedical', 3),
  ('paramedical', 'dmlt', 'PENDING-PM-DMLT', 'DMLT', 'Paramedical', 4),
  ('paramedical', 'diploma-anesthesia', 'PENDING-PM-DANES', 'Diploma in Anesthesia', 'Paramedical', 5),
  ('paramedical', 'diploma-dialysis-technology', 'PENDING-PM-DDIAL', 'Diploma in Dialysis Technology', 'Paramedical', 6),
  ('paramedical', 'diploma-cath-lab-technology', 'PENDING-PM-DCATH', 'Diploma in Cath Lab Technology', 'Paramedical', 7),
  ('paramedical', 'bpt-paramedical-pending', 'PENDING-PM-BPT', 'BPT (Pending campus confirmation)', 'Paramedical', 8),

  -- DDR Institute of Physiotherapy
  ('physiotherapy', 'bpt-physiotherapy', 'PENDING-PT-BPT', 'BPT — Bachelor of Physiotherapy', 'Physiotherapy', 1)
) AS v(college_slug, slug, code, title, category, ord)
INNER JOIN public.colleges c ON c.slug::text = v.college_slug
ON CONFLICT (slug) DO NOTHING;
