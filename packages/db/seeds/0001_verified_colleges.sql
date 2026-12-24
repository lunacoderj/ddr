-- Phase 4 Idempotent Verified Seed: Three DDR Group colleges ONLY.
-- ZERO fabricated courses, fees, faculty, students, notices, events, or contact details.
-- Safe to run repeatedly.

INSERT INTO public.colleges (
  slug,
  code,
  name,
  short_name,
  affiliation_text,
  overview,
  established_year,
  is_published
)
VALUES
  (
    'paramedical',
    'DDR-PARA',
    'DDR Paramedical College',
    'Paramedical',
    NULL,
    NULL,
    NULL,
    true
  ),
  (
    'nursing',
    'DDR-NURS',
    'DDR College of Nursing',
    'Nursing',
    NULL,
    NULL,
    NULL,
    true
  ),
  (
    'physiotherapy',
    'DDR-PHYS',
    'DDR College of Physiotherapy',
    'Physiotherapy',
    NULL,
    NULL,
    NULL,
    true
  )
ON CONFLICT (slug) DO NOTHING;
