-- CampusGuard Supabase PostgreSQL Schema & 2-College Isolated Seed
-- Project Ref: gxlhfghtlguqaqmscnxg

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.colleges (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT true,
  services_json JSONB NOT NULL DEFAULT '{"student":true,"coordinator":true,"admin":true}'::jsonb,
  admin_hash TEXT NOT NULL,
  geofence_polygon JSONB NOT NULL DEFAULT '[]'::jsonb,
  block_coords_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  wifi_bssids_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.students (
  sid TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  college_name TEXT NOT NULL,
  department TEXT NOT NULL,
  year TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  emergency_contact TEXT NOT NULL DEFAULT '',
  photo TEXT,
  anon_default BOOLEAN NOT NULL DEFAULT false,
  live_default BOOLEAN NOT NULL DEFAULT false,
  spam_strikes INTEGER NOT NULL DEFAULT 0,
  pin_hash TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.otp_codes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mobile TEXT NOT NULL,
  sid TEXT NOT NULL,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  code TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.staff (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  n TEXT NOT NULL,
  r TEXT NOT NULL,
  m TEXT NOT NULL,
  ph TEXT NOT NULL,
  cid TEXT NOT NULL UNIQUE,
  pwh TEXT NOT NULL,
  sos BOOLEAN NOT NULL DEFAULT false,
  on_leave BOOLEAN NOT NULL DEFAULT false,
  leave_approved BOOLEAN NOT NULL DEFAULT false,
  leave_until BIGINT,
  leave_reason TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.wings (
  key_name TEXT PRIMARY KEY,
  n TEXT NOT NULL,
  s TEXT NOT NULL,
  ic TEXT NOT NULL,
  c TEXT NOT NULL,
  route_to TEXT NOT NULL,
  types_json JSONB NOT NULL,
  act TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.routing_rules (
  rule_key TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  staff_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.reports (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  mod TEXT NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  loc TEXT NOT NULL,
  status TEXT NOT NULL,
  time BIGINT NOT NULL,
  anon BOOLEAN NOT NULL DEFAULT false,
  by_name TEXT NOT NULL,
  sid TEXT NOT NULL,
  mobile TEXT NOT NULL,
  photo TEXT,
  assigned_to TEXT,
  assigned_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  man BOOLEAN NOT NULL DEFAULT false,
  is_spam BOOLEAN NOT NULL DEFAULT false,
  spam_reason TEXT,
  escalated BOOLEAN NOT NULL DEFAULT false,
  p TEXT NOT NULL,
  tag TEXT NOT NULL,
  lang TEXT NOT NULL,
  rate INTEGER,
  media_meta_json JSONB,
  media_phash TEXT NOT NULL DEFAULT '',
  audio_data TEXT,
  audio_meta_json JSONB,
  description_analysis_json JSONB,
  forensics_json JSONB,
  cluster_count INTEGER NOT NULL DEFAULT 1,
  ai_verify_json JSONB,
  broadcast_status TEXT NOT NULL DEFAULT 'NONE',
  log_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  chat_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  paused_on_leave BOOLEAN NOT NULL DEFAULT false,
  urgent_reassign_requested BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.sos_alerts (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  time BIGINT NOT NULL,
  upd BIGINT NOT NULL,
  name TEXT NOT NULL,
  sid TEXT NOT NULL,
  mobile TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  to_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.trusted_contacts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_sid TEXT NOT NULL REFERENCES public.students(sid) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ph TEXT NOT NULL,
  rel TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  time BIGINT NOT NULL,
  unread BOOLEAN NOT NULL DEFAULT true,
  target_role TEXT NOT NULL DEFAULT 'all',
  target_id TEXT
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  text TEXT NOT NULL,
  time BIGINT NOT NULL,
  dismissed BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.dispatch_notes (
  idx BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  id TEXT NOT NULL,
  to_staff TEXT NOT NULL,
  time BIGINT NOT NULL,
  txt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.counselling_bookings (
  student_sid TEXT PRIMARY KEY REFERENCES public.students(sid) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  time BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.ride_pools (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  student_sid TEXT NOT NULL,
  driver_name TEXT NOT NULL,
  driver_mobile TEXT NOT NULL,
  mode TEXT NOT NULL,
  from_loc TEXT NOT NULL,
  to_loc TEXT NOT NULL,
  departure_time TEXT NOT NULL,
  seats_total INTEGER NOT NULL,
  seats_left INTEGER NOT NULL,
  vehicle_info TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Open',
  passengers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  spam_reports INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.question_papers (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  department TEXT NOT NULL,
  semester TEXT NOT NULL,
  exam_year TEXT NOT NULL,
  exam_type TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'PQP',
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  file_size INTEGER NOT NULL DEFAULT 0,
  file_url TEXT,
  file_data TEXT,
  uploaded_by TEXT NOT NULL,
  uploader_sid TEXT NOT NULL,
  summary_topics TEXT NOT NULL DEFAULT '',
  questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  downloads INTEGER NOT NULL DEFAULT 0,
  spam_reports INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.emergency_broadcasts (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  report_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  loc TEXT NOT NULL,
  campus TEXT NOT NULL,
  wing TEXT NOT NULL,
  severity TEXT NOT NULL,
  report_count INTEGER NOT NULL DEFAULT 1,
  ai_verified BOOLEAN NOT NULL DEFAULT false,
  ai_confidence INTEGER NOT NULL DEFAULT 0,
  ai_reason TEXT NOT NULL DEFAULT '',
  verified_by TEXT NOT NULL,
  media_url TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS students_college_code_idx ON public.students (college_code);
CREATE INDEX IF NOT EXISTS otp_codes_college_code_idx ON public.otp_codes (college_code);
CREATE INDEX IF NOT EXISTS otp_codes_lookup_idx ON public.otp_codes (mobile, sid, college_code, used);
CREATE INDEX IF NOT EXISTS staff_college_wing_idx ON public.staff (college_code, m);
CREATE INDEX IF NOT EXISTS routing_rules_college_idx ON public.routing_rules (college_code);
CREATE INDEX IF NOT EXISTS reports_college_time_idx ON public.reports (college_code, time DESC);
CREATE INDEX IF NOT EXISTS reports_assigned_status_idx ON public.reports (assigned_to, status);
CREATE INDEX IF NOT EXISTS reports_cluster_idx ON public.reports (college_code, loc, status, time);
CREATE INDEX IF NOT EXISTS sos_alerts_college_time_idx ON public.sos_alerts (college_code, time DESC);
CREATE INDEX IF NOT EXISTS trusted_contacts_sid_idx ON public.trusted_contacts (student_sid);
CREATE INDEX IF NOT EXISTS notifications_college_time_idx ON public.notifications (college_code, time DESC);
CREATE INDEX IF NOT EXISTS announcements_college_id_idx ON public.announcements (college_code, id DESC);
CREATE INDEX IF NOT EXISTS dispatch_notes_college_idx ON public.dispatch_notes (college_code, idx DESC);
CREATE INDEX IF NOT EXISTS reports_assigned_ids_gin_idx ON public.reports USING GIN (assigned_ids);
CREATE INDEX IF NOT EXISTS reports_spam_idx ON public.reports (college_code, is_spam);
CREATE INDEX IF NOT EXISTS notifications_target_idx ON public.notifications (college_code, target_role, target_id);
CREATE INDEX IF NOT EXISTS ride_pools_college_created_idx ON public.ride_pools (college_code, created_at DESC);
CREATE INDEX IF NOT EXISTS question_papers_college_created_idx ON public.question_papers (college_code, created_at DESC);
CREATE INDEX IF NOT EXISTS emergency_broadcasts_college_status_idx ON public.emergency_broadcasts (college_code, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_delegations (
  college_code TEXT PRIMARY KEY REFERENCES public.colleges(code) ON DELETE CASCADE,
  active BOOLEAN NOT NULL DEFAULT false,
  staff_id TEXT NOT NULL DEFAULT '',
  staff_name TEXT NOT NULL DEFAULT '',
  allowed_features JSONB NOT NULL DEFAULT '["overview","campus","reports","history","ops","smartlib"]'::jsonb,
  expires_at BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.campus_zone_embeddings (
  id TEXT PRIMARY KEY,
  college_code TEXT NOT NULL REFERENCES public.colleges(code) ON DELETE CASCADE,
  zone_name TEXT NOT NULL,
  image_url TEXT,
  embedding vector(512),
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS campus_zone_embeddings_college_idx ON public.campus_zone_embeddings (college_code, zone_name);
CREATE INDEX IF NOT EXISTS reports_media_phash_idx ON public.reports (college_code, media_phash);

ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counselling_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ride_pools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_broadcasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_zone_embeddings ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;
