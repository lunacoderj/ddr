-- Rollback script for Migration 0010 (manual recovery only — never auto-run).
-- Preserves all migrations 0000–0009 tables and historical academic records.

DROP POLICY IF EXISTS p_subject_resources_select ON public.subject_resources;
DROP POLICY IF EXISTS p_course_training_select ON public.course_training;
DROP POLICY IF EXISTS p_course_curr_sem_select ON public.course_curriculum_semesters;
DROP POLICY IF EXISTS p_course_ay_select ON public.course_academic_years;
DROP POLICY IF EXISTS p_course_images_select ON public.course_images;
DROP POLICY IF EXISTS p_college_images_select ON public.college_images;

DROP TABLE IF EXISTS public.subject_resources;
DROP TABLE IF EXISTS public.course_training;

DROP INDEX IF EXISTS idx_subjects_curriculum_year;
ALTER TABLE public.subjects
  DROP CONSTRAINT IF EXISTS chk_subjects_hours_non_neg,
  DROP CONSTRAINT IF EXISTS chk_subjects_status,
  DROP CONSTRAINT IF EXISTS chk_subjects_type,
  DROP COLUMN IF EXISTS course_academic_year_id,
  DROP COLUMN IF EXISTS curriculum_semester_id,
  DROP COLUMN IF EXISTS description,
  DROP COLUMN IF EXISTS subject_type,
  DROP COLUMN IF EXISTS theory_hours,
  DROP COLUMN IF EXISTS practical_hours,
  DROP COLUMN IF EXISTS clinical_hours,
  DROP COLUMN IF EXISTS syllabus_url,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS display_order;

DROP TABLE IF EXISTS public.course_curriculum_semesters;
DROP TABLE IF EXISTS public.course_academic_years;
DROP TABLE IF EXISTS public.course_images;
DROP TABLE IF EXISTS public.college_images;

DROP INDEX IF EXISTS idx_courses_status_order;
ALTER TABLE public.courses
  DROP CONSTRAINT IF EXISTS chk_courses_totals_positive,
  DROP CONSTRAINT IF EXISTS chk_courses_duration_unit,
  DROP CONSTRAINT IF EXISTS chk_courses_duration_positive,
  DROP CONSTRAINT IF EXISTS chk_courses_verification_status,
  DROP CONSTRAINT IF EXISTS chk_courses_status,
  DROP COLUMN IF EXISTS short_name,
  DROP COLUMN IF EXISTS course_category,
  DROP COLUMN IF EXISTS overview,
  DROP COLUMN IF EXISTS admission_information,
  DROP COLUMN IF EXISTS duration_value,
  DROP COLUMN IF EXISTS duration_unit,
  DROP COLUMN IF EXISTS total_academic_years,
  DROP COLUMN IF EXISTS total_semesters,
  DROP COLUMN IF EXISTS internship_duration,
  DROP COLUMN IF EXISTS internship_description,
  DROP COLUMN IF EXISTS career_opportunities,
  DROP COLUMN IF EXISTS training_overview,
  DROP COLUMN IF EXISTS syllabus_document_url,
  DROP COLUMN IF EXISTS course_cover_image_url,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS display_order,
  DROP COLUMN IF EXISTS deleted_at;

DROP INDEX IF EXISTS idx_colleges_status_order;
ALTER TABLE public.colleges
  DROP CONSTRAINT IF EXISTS chk_colleges_status,
  DROP COLUMN IF EXISTS short_description,
  DROP COLUMN IF EXISTS college_type,
  DROP COLUMN IF EXISTS address,
  DROP COLUMN IF EXISTS city,
  DROP COLUMN IF EXISTS district,
  DROP COLUMN IF EXISTS state,
  DROP COLUMN IF EXISTS pincode,
  DROP COLUMN IF EXISTS contact_number,
  DROP COLUMN IF EXISTS email,
  DROP COLUMN IF EXISTS website,
  DROP COLUMN IF EXISTS principal_name,
  DROP COLUMN IF EXISTS logo_url,
  DROP COLUMN IF EXISTS cover_image_url,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS display_order,
  DROP COLUMN IF EXISTS associated_hospital_name,
  DROP COLUMN IF EXISTS associated_hospital_description,
  DROP COLUMN IF EXISTS deleted_at;
