-- Phase 6 Migration 0007: Feedback & Support System + Mandatory First Fee Payment Feedback
--
-- Purely additive: preserves all 60 existing tables and RLS policies.
-- Append-only guarantees on conversation history & payment feedback via prevent_mutation().
-- ZERO fabricated tickets, ZERO fake payment records.

-- 1. Feedback enums
DO $$ BEGIN
  CREATE TYPE public.feedback_category AS ENUM (
    'login_access',
    'attendance',
    'fees_payments',
    'academic_info',
    'faculty_issue',
    'technical_issue',
    'general_feedback',
    'suggestion',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.feedback_status AS ENUM (
    'open',
    'in_progress',
    'waiting_for_user',
    'resolved',
    'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.feedback_priority AS ENUM (
    'low',
    'normal',
    'high',
    'urgent'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Feedback tickets (Student & Faculty submit; Super Admin views/responds)
CREATE TABLE IF NOT EXISTS public.feedback_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  ticket_number varchar(40) NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  username_snapshot varchar(64),
  user_role public.user_role NOT NULL,
  college_id uuid REFERENCES public.colleges(id) ON DELETE restrict,
  category public.feedback_category NOT NULL,
  subject varchar(200) NOT NULL,
  description text NOT NULL,
  status public.feedback_status NOT NULL DEFAULT 'open',
  priority public.feedback_priority NOT NULL DEFAULT 'normal',
  assigned_to_user_id uuid REFERENCES public.user_profiles(id) ON DELETE set null,
  resolved_at timestamp with time zone,
  closed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_feedback_submitter_role CHECK (user_role IN ('student', 'faculty'))
);
CREATE INDEX IF NOT EXISTS idx_feedback_tickets_user_created
  ON public.feedback_tickets (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_tickets_status_created
  ON public.feedback_tickets (status, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_tickets_college_status
  ON public.feedback_tickets (college_id, status);

-- 3. Feedback conversation messages (APPEND-ONLY — preserves complete response history)
CREATE TABLE IF NOT EXISTS public.feedback_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  ticket_id uuid NOT NULL REFERENCES public.feedback_tickets(id) ON DELETE restrict,
  sender_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  sender_role public.user_role NOT NULL,
  body text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_feedback_msg_body_non_empty CHECK (length(trim(body)) > 0)
);
CREATE INDEX IF NOT EXISTS idx_feedback_messages_ticket_created
  ON public.feedback_messages (ticket_id, created_at);

-- 4. Private ticket attachments (stored via StorageProvider — never publicly exposed)
CREATE TABLE IF NOT EXISTS public.feedback_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  ticket_id uuid NOT NULL REFERENCES public.feedback_tickets(id) ON DELETE restrict,
  message_id uuid REFERENCES public.feedback_messages(id) ON DELETE restrict,
  uploaded_by_user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  storage_key varchar(500) NOT NULL UNIQUE,
  original_filename varchar(255) NOT NULL,
  mime_type varchar(120) NOT NULL,
  file_size_bytes integer NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_feedback_att_size_bounds CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880)
);
CREATE INDEX IF NOT EXISTS idx_feedback_attachments_ticket
  ON public.feedback_attachments (ticket_id);

-- 5. Mandatory first successful fee payment feedback (APPEND-ONLY, 1 per student)
CREATE TABLE IF NOT EXISTS public.payment_experience_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  student_id uuid NOT NULL UNIQUE REFERENCES public.student_profiles(id) ON DELETE restrict,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE restrict,
  payment_id uuid NOT NULL UNIQUE REFERENCES public.payment_records(id) ON DELETE restrict,
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE restrict,
  rating integer NOT NULL,
  was_easy boolean NOT NULL,
  was_fast boolean NOT NULL,
  instructions_clear boolean NOT NULL,
  had_problems boolean NOT NULL,
  comments text,
  submitted_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT chk_pay_feedback_rating_bounds CHECK (rating >= 1 AND rating <= 5)
);
CREATE INDEX IF NOT EXISTS idx_pay_feedback_college_submitted
  ON public.payment_experience_feedback (college_id, submitted_at);

-- 6. Triggers: updated_at + append-only immutability
DROP TRIGGER IF EXISTS trg_feedback_tickets_updated_at ON public.feedback_tickets;
CREATE TRIGGER trg_feedback_tickets_updated_at
  BEFORE UPDATE ON public.feedback_tickets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_feedback_messages_append_only ON public.feedback_messages;
CREATE TRIGGER trg_feedback_messages_append_only
  BEFORE UPDATE OR DELETE ON public.feedback_messages
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

DROP TRIGGER IF EXISTS trg_payment_experience_feedback_append_only ON public.payment_experience_feedback;
CREATE TRIGGER trg_payment_experience_feedback_append_only
  BEFORE UPDATE OR DELETE ON public.payment_experience_feedback
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

-- 7. Strict RLS (64/64 tables RLS-enabled)
ALTER TABLE public.feedback_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_experience_feedback ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  has_anon boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
  has_authenticated boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
  IF has_anon THEN
    EXECUTE 'REVOKE ALL ON public.feedback_tickets, public.feedback_messages, public.feedback_attachments, public.payment_experience_feedback FROM anon;';
  END IF;

  IF has_authenticated THEN
    EXECUTE 'REVOKE ALL ON public.feedback_tickets, public.feedback_messages, public.feedback_attachments, public.payment_experience_feedback FROM authenticated;';
    EXECUTE 'GRANT SELECT ON public.feedback_tickets, public.feedback_messages, public.feedback_attachments, public.payment_experience_feedback TO authenticated;';

    DROP POLICY IF EXISTS p_feedback_tickets_select ON public.feedback_tickets;
    CREATE POLICY p_feedback_tickets_select ON public.feedback_tickets
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
      );

    DROP POLICY IF EXISTS p_feedback_messages_select ON public.feedback_messages;
    CREATE POLICY p_feedback_messages_select ON public.feedback_messages
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (
          SELECT 1 FROM public.feedback_tickets t
          WHERE t.id = feedback_messages.ticket_id
            AND t.user_id = public.current_app_user_id()
        )
      );

    DROP POLICY IF EXISTS p_feedback_attachments_select ON public.feedback_attachments;
    CREATE POLICY p_feedback_attachments_select ON public.feedback_attachments
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin(public.current_app_user_id())
        OR EXISTS (
          SELECT 1 FROM public.feedback_tickets t
          WHERE t.id = feedback_attachments.ticket_id
            AND t.user_id = public.current_app_user_id()
        )
      );

    DROP POLICY IF EXISTS p_payment_feedback_select ON public.payment_experience_feedback;
    CREATE POLICY p_payment_feedback_select ON public.payment_experience_feedback
      FOR SELECT TO authenticated
      USING (
        user_id = public.current_app_user_id()
        OR public.is_super_admin(public.current_app_user_id())
        OR public.is_principal(public.current_app_user_id())
      );
  END IF;
END;
$$;
