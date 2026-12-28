-- Dynamic Academic Management Migration 0010
-- Purely additive: preserves migrations 0000–0009, all 70 existing tables,
-- historical records, RLS policies, and the 5-login-role architecture.
--
-- Reuses existing: colleges, courses, subjects, academic_years (cohort), semesters (cohort), syllabus_documents.
-- Adds 6 normalized tables (total: 76 public tables, 76/76 RLS-enabled):
--   1. college_images
--   2. course_images
--   3. course_academic_years (per-course curriculum years — independent of cohort academic_years)
--   4. course_curriculum_semesters (per-course optional semesters under course_academic_years)
--   5. course_training
--   6. subject_resources

-- 1. Extend public.colleges with rich dynamic metadata & optional associated hospital
ALTER TABLE public.colleges
  ADD COLUMN IF NOT EXISTS short_description text,
  ADD COLUMN IF NOT EXISTS college_type varchar(80),
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS city varchar(100),
  ADD COLUMN IF NOT EXISTS district varchar(100),
  ADD COLUMN IF NOT EXISTS state varchar(100),
  ADD COLUMN IF NOT EXISTS pincode varchar(16),
  ADD COLUMN IF NOT EXISTS contact_number varchar(32),
  ADD COLUMN IF NOT EXISTS email varchar(160),
  ADD COLUMN IF NOT EXISTS website varchar(300),
  ADD COLUMN IF NOT EXISTS principal_name varchar(160),
  ADD COLUMN IF NOT EXISTS logo_url varchar(600),
  ADD COLUMN IF NOT EXISTS cover_image_url varchar(600),
  ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS associated_hospital_name varchar(200),
  ADD COLUMN IF NOT EXISTS associated_hospital_description text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;

DO $$ BEGIN
  ALTER TABLE public.colleges
    ADD CONSTRAINT chk_colleges_status CHECK (status IN ('draft', 'published', 'inactive'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_colleges_status_order
  ON public.colleges (status, display_order);

--> statement-breakpoint

-- 2. Extend public.courses with full academic, internship, training, verification & lifecycle metadata
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS short_name varchar(80),
  ADD COLUMN IF NOT EXISTS course_category varchar(80),
  ADD COLUMN IF NOT EXISTS overview text,
  ADD COLUMN IF NOT EXISTS admission_information text,
  ADD COLUMN IF NOT EXISTS duration_value integer,
  ADD COLUMN IF NOT EXISTS duration_unit varchar(32),
  ADD COLUMN IF NOT EXISTS total_academic_years integer,
  ADD COLUMN IF NOT EXISTS total_semesters integer,
  ADD COLUMN IF NOT EXISTS internship_duration varchar(120),
  ADD COLUMN IF NOT EXISTS internship_description text,
  ADD COLUMN IF NOT EXISTS career_opportunities text,
  ADD COLUMN IF NOT EXISTS training_overview text,
  ADD COLUMN IF NOT EXISTS syllabus_document_url varchar(600),
  ADD COLUMN IF NOT EXISTS course_cover_image_url varchar(600),
  ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS verification_status varchar(24) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;

DO $$ BEGIN
  ALTER TABLE public.courses
    ADD CONSTRAINT chk_courses_status CHECK (status IN ('draft', 'published', 'inactive'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.courses
    ADD CONSTRAINT chk_courses_verification_status CHECK (verification_status IN ('pending', 'verified'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.courses
    ADD CONSTRAINT chk_courses_duration_positive CHECK (duration_value IS NULL OR duration_value > 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.courses
    ADD CONSTRAINT chk_courses_duration_unit CHECK (duration_unit IS NULL OR duration_unit IN ('months', 'years', 'semesters'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.courses
    ADD CONSTRAINT chk_courses_totals_positive CHECK (
      (total_academic_years IS NULL OR total_academic_years > 0) AND
      (total_semesters IS NULL OR total_semesters > 0)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_courses_status_order
  ON public.courses (college_id, status, display_order);

--> statement-breakpoint

-- 3. College Images Gallery
CREATE TABLE IF NOT EXISTS public.college_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE restrict,
  storage_key varchar(500),
  image_url varchar(600) NOT NULL,
  image_title varchar(200) NOT NULL,
  image_description text,
  image_category varchar(40) NOT NULL DEFAULT 'other',
  alt_text varchar(240),
  mime_type varchar(120),
  file_size_bytes integer,
  display_order integer NOT NULL DEFAULT 0,
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_college_img_category CHECK (
    image_category IN ('building', 'campus', 'classroom', 'laboratory', 'library', 'facilities', 'hospital', 'events', 'other')
  ),
  CONSTRAINT chk_college_img_size CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS idx_college_images_college_order
  ON public.college_images (college_id, display_order);

--> statement-breakpoint

-- 4. Course Images Gallery
CREATE TABLE IF NOT EXISTS public.course_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE restrict,
  storage_key varchar(500),
  image_url varchar(600) NOT NULL,
  image_title varchar(200) NOT NULL,
  image_description text,
  image_category varchar(40) NOT NULL DEFAULT 'other',
  alt_text varchar(240),
  mime_type varchar(120),
  file_size_bytes integer,
  display_order integer NOT NULL DEFAULT 0,
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_course_img_category CHECK (
    image_category IN (
      'course_overview', 'classroom', 'practical', 'laboratory', 'equipment',
      'hospital_training', 'clinical_training', 'internship', 'student_activities', 'other'
    )
  ),
  CONSTRAINT chk_course_img_size CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS idx_course_images_course_order
  ON public.course_images (course_id, display_order);

--> statement-breakpoint

-- 5. Per-Course Curriculum Academic Years (First Year, Second Year, ... unlimited)
CREATE TABLE IF NOT EXISTS public.course_academic_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE restrict,
  year_number integer NOT NULL,
  year_title varchar(120) NOT NULL,
  description text,
  duration varchar(80),
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_course_ay_number CHECK (year_number > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_course_academic_years_course_num
  ON public.course_academic_years (course_id, year_number);

CREATE INDEX IF NOT EXISTS idx_course_academic_years_order
  ON public.course_academic_years (course_id, display_order);

--> statement-breakpoint

-- 6. Optional Per-Year Curriculum Semesters
CREATE TABLE IF NOT EXISTS public.course_curriculum_semesters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE restrict,
  academic_year_id uuid NOT NULL REFERENCES public.course_academic_years(id) ON DELETE restrict,
  semester_number integer NOT NULL,
  semester_name varchar(120) NOT NULL,
  description text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_course_curr_sem_number CHECK (semester_number > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_course_curr_sem_year_num
  ON public.course_curriculum_semesters (academic_year_id, semester_number);

CREATE INDEX IF NOT EXISTS idx_course_curr_sem_course
  ON public.course_curriculum_semesters (course_id, display_order);

--> statement-breakpoint

-- 7. Extend existing public.subjects with curriculum links, descriptions, types & hours
ALTER TABLE public.subjects
  ADD COLUMN IF NOT EXISTS course_academic_year_id uuid REFERENCES public.course_academic_years(id) ON DELETE set null,
  ADD COLUMN IF NOT EXISTS curriculum_semester_id uuid REFERENCES public.course_curriculum_semesters(id) ON DELETE set null,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS subject_type varchar(32) NOT NULL DEFAULT 'Theory',
  ADD COLUMN IF NOT EXISTS theory_hours integer,
  ADD COLUMN IF NOT EXISTS practical_hours integer,
  ADD COLUMN IF NOT EXISTS clinical_hours integer,
  ADD COLUMN IF NOT EXISTS syllabus_url varchar(600),
  ADD COLUMN IF NOT EXISTS status varchar(24) NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

DO $$ BEGIN
  ALTER TABLE public.subjects
    ADD CONSTRAINT chk_subjects_type CHECK (subject_type IN ('Theory', 'Practical', 'Clinical', 'Internship', 'Other'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.subjects
    ADD CONSTRAINT chk_subjects_status CHECK (status IN ('draft', 'published', 'inactive'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE public.subjects
    ADD CONSTRAINT chk_subjects_hours_non_neg CHECK (
      (theory_hours IS NULL OR theory_hours >= 0) AND
      (practical_hours IS NULL OR practical_hours >= 0) AND
      (clinical_hours IS NULL OR clinical_hours >= 0)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_subjects_curriculum_year
  ON public.subjects (course_id, course_academic_year_id, curriculum_semester_id, display_order);

--> statement-breakpoint

-- 8. Course Training & Internship Records
CREATE TABLE IF NOT EXISTS public.course_training (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE restrict,
  course_academic_year_id uuid REFERENCES public.course_academic_years(id) ON DELETE set null,
  training_title varchar(200) NOT NULL,
  training_type varchar(48) NOT NULL,
  training_description text,
  learning_objectives text,
  training_location varchar(200),
  duration varchar(80),
  assessment_method text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_course_training_type CHECK (
    training_type IN (
      'Laboratory', 'Clinical', 'Hospital', 'Practical',
      'Field Training', 'Community Training', 'Industrial Training', 'Internship', 'Other'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_course_training_course_order
  ON public.course_training (course_id, display_order);

--> statement-breakpoint

-- 9. Subject Resources (PDFs, Documents, Images, Videos, External Links)
CREATE TABLE IF NOT EXISTS public.subject_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE restrict,
  resource_title varchar(200) NOT NULL,
  resource_description text,
  resource_type varchar(32) NOT NULL,
  storage_key varchar(500),
  resource_url varchar(600),
  mime_type varchar(120),
  file_size_bytes integer,
  is_published boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_subject_res_type CHECK (
    resource_type IN ('PDF', 'Document', 'Image', 'Video', 'External Link', 'Other')
  ),
  CONSTRAINT chk_subject_res_size CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS idx_subject_resources_subject_order
  ON public.subject_resources (subject_id, display_order);

--> statement-breakpoint

-- 10. updated_at triggers on all 6 new tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'college_images',
    'course_images',
    'course_academic_years',
    'course_curriculum_semesters',
    'course_training',
    'subject_resources'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;

--> statement-breakpoint

-- 11. Strict RLS on all 6 new tables (76/76 tables RLS-enabled)
ALTER TABLE public.college_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_curriculum_semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_training ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_resources ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.college_images, public.course_images, public.course_academic_years, public.course_curriculum_semesters, public.course_training, public.subject_resources FROM anon;';
  END IF;

  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON public.college_images, public.course_images, public.course_academic_years, public.course_curriculum_semesters, public.course_training, public.subject_resources FROM authenticated;';
    EXECUTE 'GRANT SELECT ON public.college_images, public.course_images, public.course_academic_years, public.course_curriculum_semesters, public.course_training, public.subject_resources TO authenticated;';

    DROP POLICY IF EXISTS p_college_images_select ON public.college_images;
    CREATE POLICY p_college_images_select ON public.college_images
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (SELECT 1 FROM public.colleges c WHERE c.id = college_id AND c.is_published = true)
      );

    DROP POLICY IF EXISTS p_course_images_select ON public.course_images;
    CREATE POLICY p_course_images_select ON public.course_images
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (SELECT 1 FROM public.courses cr WHERE cr.id = course_id AND cr.is_published = true)
      );

    DROP POLICY IF EXISTS p_course_ay_select ON public.course_academic_years;
    CREATE POLICY p_course_ay_select ON public.course_academic_years
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (SELECT 1 FROM public.courses cr WHERE cr.id = course_id AND cr.is_published = true)
      );

    DROP POLICY IF EXISTS p_course_curr_sem_select ON public.course_curriculum_semesters;
    CREATE POLICY p_course_curr_sem_select ON public.course_curriculum_semesters
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (SELECT 1 FROM public.courses cr WHERE cr.id = course_id AND cr.is_published = true)
      );

    DROP POLICY IF EXISTS p_course_training_select ON public.course_training;
    CREATE POLICY p_course_training_select ON public.course_training
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (SELECT 1 FROM public.courses cr WHERE cr.id = course_id AND cr.is_published = true)
      );

    DROP POLICY IF EXISTS p_subject_resources_select ON public.subject_resources;
    CREATE POLICY p_subject_resources_select ON public.subject_resources
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR (
          is_published = true
          AND EXISTS (
            SELECT 1 FROM public.subjects s
            INNER JOIN public.courses cr ON cr.id = s.course_id
            WHERE s.id = subject_id AND cr.is_published = true
          )
        )
      );
  END IF;
END;
$$;
