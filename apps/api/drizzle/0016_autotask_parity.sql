CREATE TABLE "change_logs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "change_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"entity_type" text NOT NULL,
	"entity_id" integer NOT NULL,
	"field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"changed_by_id" integer,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text DEFAULT 'user' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "live_links" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "live_links_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"entity_type" text NOT NULL,
	"url_template" text NOT NULL,
	"open_in_new_tab" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resource_roles" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "resource_roles_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"hourly_rate" numeric(14, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "resource_roles_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "entity_notes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "entity_notes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"entity_type" text NOT NULL,
	"entity_id" integer NOT NULL,
	"body" text NOT NULL,
	"visibility" text DEFAULT 'internal' NOT NULL,
	"user_id" integer,
	"reply_to_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_charges" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ticket_charges_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ticket_id" integer NOT NULL,
	"description" text NOT NULL,
	"quantity" numeric(10, 2) DEFAULT 1 NOT NULL,
	"unit_price" numeric(14, 2) DEFAULT 0 NOT NULL,
	"unit_cost" numeric(14, 2),
	"billable" boolean DEFAULT true NOT NULL,
	"product_id" integer,
	"service_id" integer,
	"charged_on" date NOT NULL,
	"invoice_id" integer,
	"created_by_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_cis" (
	"ticket_id" integer NOT NULL,
	"ci_id" integer NOT NULL,
	"added_by_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_cis_ticket_id_ci_id_pk" PRIMARY KEY("ticket_id","ci_id")
);
--> statement-breakpoint
CREATE TABLE "ticket_contacts" (
	"ticket_id" integer NOT NULL,
	"contact_id" integer NOT NULL,
	"added_by_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_contacts_ticket_id_contact_id_pk" PRIMARY KEY("ticket_id","contact_id")
);
--> statement-breakpoint
CREATE TABLE "ticket_resources" (
	"ticket_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"role_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_resources_ticket_id_user_id_pk" PRIMARY KEY("ticket_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "to_dos" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "to_dos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"entity_type" text NOT NULL,
	"entity_id" integer NOT NULL,
	"title" text NOT NULL,
	"due_at" timestamp with time zone,
	"assigned_user_id" integer,
	"done_at" timestamp with time zone,
	"created_by_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ci_types" ADD COLUMN "field_set" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sla_targets" ADD COLUMN "resolution_plan_minutes" integer;--> statement-breakpoint
ALTER TABLE "ticket_priorities" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "ticket_statuses" ADD COLUMN "is_waiting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_statuses" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "classification" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "status" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "billing_contact_id" integer;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "short_code" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "company_number" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "tax_id" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "tax_region" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "service_desk_language" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "invoice_language" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "territory" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "phone2" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "fax" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "m365_tenant_id" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "rmm_site_id" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "itglue_org_url" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "alert_company_detail" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "alert_ticket_detail" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "middle_name" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "name_prefix" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "name_suffix" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "email2" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "email3" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "phone_ext" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "alt_phone" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "address1" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "address2" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "postal_code" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "x_url" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "facebook_url" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "is_billing_contact" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "opt_out_tickets" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "opt_out_sales" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "opt_out_surveys" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "alert_contact_detail" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "alert_ticket_detail" text;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "reference_number" text;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "reference_name" text;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "installed_by_id" integer;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "vendor_company_id" integer;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "area" text;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "contract_id" integer;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "service_id" integer;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "sla_id" integer;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "reviewed_for_contract" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "itglue_url" text;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD COLUMN "rmm_device_id" text;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "reply_to_id" integer;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "notified_recipients" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "email_from" text;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "email_to" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "email_cc" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "email_subject" text;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD COLUMN "eml_attachment_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "resolution_plan_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "resolution_plan_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "snoozed_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "queue_before_snooze_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "external_ticket_id" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "documentation_url" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "folder_url" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "csat_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "csat_submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "csat_score" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "opportunity_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "service_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "work_type_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "problem_ticket_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "merged_into_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "last_activity_by_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "primary_resource_role_id" integer;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "notify_resources_on_note" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "change_logs" ADD CONSTRAINT "change_logs_changed_by_id_users_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_notes" ADD CONSTRAINT "entity_notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_notes" ADD CONSTRAINT "entity_notes_reply_to_id_entity_notes_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."entity_notes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_charges" ADD CONSTRAINT "ticket_charges_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_charges" ADD CONSTRAINT "ticket_charges_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_charges" ADD CONSTRAINT "ticket_charges_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_charges" ADD CONSTRAINT "ticket_charges_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_charges" ADD CONSTRAINT "ticket_charges_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_cis" ADD CONSTRAINT "ticket_cis_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_cis" ADD CONSTRAINT "ticket_cis_ci_id_configuration_items_id_fk" FOREIGN KEY ("ci_id") REFERENCES "public"."configuration_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_cis" ADD CONSTRAINT "ticket_cis_added_by_id_users_id_fk" FOREIGN KEY ("added_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_contacts" ADD CONSTRAINT "ticket_contacts_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_contacts" ADD CONSTRAINT "ticket_contacts_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_contacts" ADD CONSTRAINT "ticket_contacts_added_by_id_users_id_fk" FOREIGN KEY ("added_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_resources" ADD CONSTRAINT "ticket_resources_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_resources" ADD CONSTRAINT "ticket_resources_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_resources" ADD CONSTRAINT "ticket_resources_role_id_resource_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."resource_roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "to_dos" ADD CONSTRAINT "to_dos_assigned_user_id_users_id_fk" FOREIGN KEY ("assigned_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "to_dos" ADD CONSTRAINT "to_dos_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "change_logs_entity_idx" ON "change_logs" USING btree ("entity_type","entity_id","changed_at");--> statement-breakpoint
CREATE INDEX "entity_notes_entity_idx" ON "entity_notes" USING btree ("entity_type","entity_id","created_at");--> statement-breakpoint
CREATE INDEX "ticket_charges_ticket_idx" ON "ticket_charges" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "ticket_cis_ci_idx" ON "ticket_cis" USING btree ("ci_id");--> statement-breakpoint
CREATE INDEX "ticket_contacts_contact_idx" ON "ticket_contacts" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "ticket_resources_user_idx" ON "ticket_resources" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "to_dos_entity_idx" ON "to_dos" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "to_dos_assignee_idx" ON "to_dos" USING btree ("assigned_user_id");--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_billing_contact_id_contacts_id_fk" FOREIGN KEY ("billing_contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_installed_by_id_users_id_fk" FOREIGN KEY ("installed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_vendor_company_id_companies_id_fk" FOREIGN KEY ("vendor_company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuration_items" ADD CONSTRAINT "configuration_items_sla_id_sla_policies_id_fk" FOREIGN KEY ("sla_id") REFERENCES "public"."sla_policies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD CONSTRAINT "ticket_notes_reply_to_id_ticket_notes_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."ticket_notes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_notes" ADD CONSTRAINT "ticket_notes_eml_attachment_id_attachments_id_fk" FOREIGN KEY ("eml_attachment_id") REFERENCES "public"."attachments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_queue_before_snooze_id_queues_id_fk" FOREIGN KEY ("queue_before_snooze_id") REFERENCES "public"."queues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_work_type_id_work_types_id_fk" FOREIGN KEY ("work_type_id") REFERENCES "public"."work_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_problem_ticket_id_tickets_id_fk" FOREIGN KEY ("problem_ticket_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_merged_into_id_tickets_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_last_activity_by_id_users_id_fk" FOREIGN KEY ("last_activity_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_primary_resource_role_id_resource_roles_id_fk" FOREIGN KEY ("primary_resource_role_id") REFERENCES "public"."resource_roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "ticket_statuses" SET "is_waiting" = true WHERE "pauses_sla" = true;
