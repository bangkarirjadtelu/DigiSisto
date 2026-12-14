CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor_user_id" uuid,
	"actor_email" varchar(255),
	"actor_role" varchar(64),
	"action" varchar(100) NOT NULL,
	"resource_type" varchar(64) NOT NULL,
	"resource_id" varchar(128),
	"status" varchar(32) DEFAULT 'SUCCESS' NOT NULL,
	"ip_address" varchar(64),
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"employee_id" uuid NOT NULL,
	"change_type" varchar(64) NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"description" text NOT NULL,
	"actor_user_id" uuid,
	"actor_email" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_statuses" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(80) NOT NULL,
	"name" varchar(120) NOT NULL,
	"is_active_employment" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employee_statuses_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nip" varchar(64) NOT NULL,
	"name" varchar(200) NOT NULL,
	"unit_id" integer NOT NULL,
	"unit_code" varchar(64) NOT NULL,
	"structural_position" varchar(200) DEFAULT '' NOT NULL,
	"functional_level" varchar(80) DEFAULT '' NOT NULL,
	"work_location" varchar(200) DEFAULT '' NOT NULL,
	"status_id" integer NOT NULL,
	"status_name" varchar(120) NOT NULL,
	"level_1" varchar(160) DEFAULT 'Rektorat' NOT NULL,
	"level_2" varchar(160) DEFAULT '' NOT NULL,
	"level_3" varchar(160) DEFAULT '—' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_nip_unique" UNIQUE("nip")
);
--> statement-breakpoint
CREATE TABLE "external_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"external_position_id" integer NOT NULL,
	"employee_id" uuid,
	"employee_nip" varchar(64) NOT NULL,
	"employee_name" varchar(200) NOT NULL,
	"home_unit" varchar(64) NOT NULL,
	"external_role" varchar(255) NOT NULL,
	"organization" varchar(255) NOT NULL,
	"category" varchar(32) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"sk_number" varchar(120) NOT NULL,
	"status" varchar(32) DEFAULT 'Aktif' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "external_assignments_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "external_positions" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"organization" varchar(255) NOT NULL,
	"category" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "formation_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"formation_id" uuid NOT NULL,
	"employee_id" uuid,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_by_user_id" uuid,
	"sk_number" varchar(120),
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formation_assignments_formation_id_unique" UNIQUE("formation_id")
);
--> statement-breakpoint
CREATE TABLE "formation_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(120) NOT NULL,
	"name" varchar(120) NOT NULL,
	"level" varchar(32) NOT NULL,
	"is_expandable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formation_groups_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "formation_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"formation_id" uuid,
	"formation_code" varchar(64),
	"event_type" varchar(64) NOT NULL,
	"summary" text NOT NULL,
	"payload" jsonb,
	"actor_user_id" uuid,
	"actor_email" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "formations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"sotk_title" varchar(255) NOT NULL,
	"group_id" integer NOT NULL,
	"group_name" varchar(120) NOT NULL,
	"level" varchar(32) NOT NULL,
	"location_0337" varchar(255) NOT NULL,
	"unit_id" integer NOT NULL,
	"unit_code" varchar(64) NOT NULL,
	"quota" integer DEFAULT 1 NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_code" varchar(64) NOT NULL,
	"filename" varchar(255) NOT NULL,
	"file_hash" varchar(128) NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"total_rows" integer NOT NULL,
	"valid_rows" integer NOT NULL,
	"inserted_rows" integer DEFAULT 0 NOT NULL,
	"updated_rows" integer DEFAULT 0 NOT NULL,
	"failed_rows" integer DEFAULT 0 NOT NULL,
	"status" varchar(32) DEFAULT 'PREVIEW' NOT NULL,
	"uploaded_by_user_id" uuid,
	"committed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_batches_batch_code_unique" UNIQUE("batch_code")
);
--> statement-breakpoint
CREATE TABLE "import_records" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"batch_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"nip" varchar(64),
	"raw_payload" jsonb NOT NULL,
	"validation_status" varchar(32) NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"identifier" varchar(255) NOT NULL,
	"ip_address" varchar(64) NOT NULL,
	"succeeded" boolean DEFAULT false NOT NULL,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizational_units" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(200) NOT NULL,
	"parent_code" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizational_units_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "position_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"formation_id" uuid NOT NULL,
	"employee_id" uuid,
	"employee_nip" varchar(64),
	"employee_name" varchar(200),
	"action" varchar(64) NOT NULL,
	"previous_employee_name" varchar(200),
	"period_label" varchar(120),
	"effective_from" date,
	"effective_to" date,
	"note" text,
	"actor_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(64) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(128) NOT NULL,
	"csrf_token" varchar(128) NOT NULL,
	"ip_address" varchar(64),
	"user_agent" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" integer NOT NULL,
	"name" varchar(150) NOT NULL,
	"email" varchar(255) NOT NULL,
	"nip" varchar(64),
	"unit_code" varchar(64),
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_nip_unique" UNIQUE("nip")
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_history" ADD CONSTRAINT "employee_history_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_history" ADD CONSTRAINT "employee_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_unit_id_organizational_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."organizational_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_status_id_employee_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."employee_statuses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_assignments" ADD CONSTRAINT "external_assignments_external_position_id_external_positions_id_fk" FOREIGN KEY ("external_position_id") REFERENCES "public"."external_positions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_assignments" ADD CONSTRAINT "external_assignments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_assignments" ADD CONSTRAINT "external_assignments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formation_assignments" ADD CONSTRAINT "formation_assignments_formation_id_formations_id_fk" FOREIGN KEY ("formation_id") REFERENCES "public"."formations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formation_assignments" ADD CONSTRAINT "formation_assignments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formation_assignments" ADD CONSTRAINT "formation_assignments_assigned_by_user_id_users_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formation_history" ADD CONSTRAINT "formation_history_formation_id_formations_id_fk" FOREIGN KEY ("formation_id") REFERENCES "public"."formations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formation_history" ADD CONSTRAINT "formation_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formations" ADD CONSTRAINT "formations_group_id_formation_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."formation_groups"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formations" ADD CONSTRAINT "formations_unit_id_organizational_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."organizational_units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_records" ADD CONSTRAINT "import_records_batch_id_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_history" ADD CONSTRAINT "position_history_formation_id_formations_id_fk" FOREIGN KEY ("formation_id") REFERENCES "public"."formations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_history" ADD CONSTRAINT "position_history_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_history" ADD CONSTRAINT "position_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_actor_user_id" ON "audit_logs" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_action" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_employee_history_employee_id" ON "employee_history" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_employee_history_created_at" ON "employee_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_employees_name" ON "employees" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_employees_unit_code" ON "employees" USING btree ("unit_code");--> statement-breakpoint
CREATE INDEX "idx_employees_status_name" ON "employees" USING btree ("status_name");--> statement-breakpoint
CREATE INDEX "idx_employees_is_active" ON "employees" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_external_assignments_category" ON "external_assignments" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_external_assignments_status" ON "external_assignments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_external_assignments_home_unit" ON "external_assignments" USING btree ("home_unit");--> statement-breakpoint
CREATE INDEX "idx_external_assignments_nip" ON "external_assignments" USING btree ("employee_nip");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_external_positions_title_org" ON "external_positions" USING btree ("title","organization");--> statement-breakpoint
CREATE INDEX "idx_formation_assignments_employee_id" ON "formation_assignments" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_formation_history_formation_id" ON "formation_history" USING btree ("formation_id");--> statement-breakpoint
CREATE INDEX "idx_formation_history_created_at" ON "formation_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_formations_unit_code" ON "formations" USING btree ("unit_code");--> statement-breakpoint
CREATE INDEX "idx_formations_group_name" ON "formations" USING btree ("group_name");--> statement-breakpoint
CREATE INDEX "idx_formations_level" ON "formations" USING btree ("level");--> statement-breakpoint
CREATE INDEX "idx_formations_archived" ON "formations" USING btree ("is_archived");--> statement-breakpoint
CREATE INDEX "idx_import_batches_file_hash" ON "import_batches" USING btree ("file_hash");--> statement-breakpoint
CREATE INDEX "idx_import_batches_status" ON "import_batches" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_import_records_batch_id" ON "import_records" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_identifier_time" ON "login_attempts" USING btree ("identifier","attempted_at");--> statement-breakpoint
CREATE INDEX "idx_login_attempts_ip_time" ON "login_attempts" USING btree ("ip_address","attempted_at");--> statement-breakpoint
CREATE INDEX "idx_position_history_formation_id" ON "position_history" USING btree ("formation_id");--> statement-breakpoint
CREATE INDEX "idx_position_history_employee_id" ON "position_history" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_user_sessions_user_id" ON "user_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_sessions_expires_at" ON "user_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_users_role_id" ON "users" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_users_unit_code" ON "users" USING btree ("unit_code");