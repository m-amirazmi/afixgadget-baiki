CREATE TABLE "repair_issue_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"label" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"status" "taxonomy_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_ticket_issues" (
	"repair_ticket_id" uuid NOT NULL,
	"issue_option_id" uuid NOT NULL,
	"label_snapshot" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repair_ticket_issues_repair_ticket_id_issue_option_id_pk" PRIMARY KEY("repair_ticket_id","issue_option_id")
);
--> statement-breakpoint
ALTER TABLE "repair_tickets" ALTER COLUMN "reported_issue" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "repair_issue_options" ADD CONSTRAINT "repair_issue_options_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_issues" ADD CONSTRAINT "repair_ticket_issues_repair_ticket_id_repair_tickets_id_fk" FOREIGN KEY ("repair_ticket_id") REFERENCES "public"."repair_tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_ticket_issues" ADD CONSTRAINT "repair_ticket_issues_issue_option_id_repair_issue_options_id_fk" FOREIGN KEY ("issue_option_id") REFERENCES "public"."repair_issue_options"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "repair_issue_options_category_label_uidx" ON "repair_issue_options" USING btree ("category_id","label");--> statement-breakpoint
CREATE INDEX "repair_issue_options_category_status_idx" ON "repair_issue_options" USING btree ("category_id","status");--> statement-breakpoint
CREATE INDEX "repair_ticket_issues_option_id_idx" ON "repair_ticket_issues" USING btree ("issue_option_id");