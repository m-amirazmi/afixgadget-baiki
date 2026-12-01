WITH ranked_options AS (
	SELECT
		"id",
		first_value("id") OVER (
			PARTITION BY "label"
			ORDER BY "created_at", "id"
		) AS "canonical_id",
		min("sort_order") OVER (PARTITION BY "label") AS "sort_order",
		bool_or("status" = 'ACTIVE') OVER (PARTITION BY "label") AS "is_active"
	FROM "repair_issue_options"
)
UPDATE "repair_issue_options" AS canonical
SET
	"sort_order" = ranked_options."sort_order",
	"status" = CASE
		WHEN ranked_options."is_active" THEN 'ACTIVE'::"taxonomy_status"
		ELSE 'INACTIVE'::"taxonomy_status"
	END
FROM ranked_options
WHERE canonical."id" = ranked_options."canonical_id";
--> statement-breakpoint
WITH issue_map AS (
	SELECT
		"id",
		first_value("id") OVER (
			PARTITION BY "label"
			ORDER BY "created_at", "id"
		) AS "canonical_id"
	FROM "repair_issue_options"
)
DELETE FROM "repair_ticket_issues" AS duplicate_link
USING issue_map
WHERE duplicate_link."issue_option_id" = issue_map."id"
	AND issue_map."id" <> issue_map."canonical_id"
	AND EXISTS (
		SELECT 1
		FROM "repair_ticket_issues" AS other_link
		JOIN issue_map AS other_map
			ON other_link."issue_option_id" = other_map."id"
		WHERE other_link."repair_ticket_id" = duplicate_link."repair_ticket_id"
			AND other_map."canonical_id" = issue_map."canonical_id"
			AND (
				other_map."id" = other_map."canonical_id"
				OR other_link."issue_option_id" < duplicate_link."issue_option_id"
			)
	);
--> statement-breakpoint
WITH issue_map AS (
	SELECT
		"id",
		first_value("id") OVER (
			PARTITION BY "label"
			ORDER BY "created_at", "id"
		) AS "canonical_id"
	FROM "repair_issue_options"
)
UPDATE "repair_ticket_issues" AS ticket_issue
SET "issue_option_id" = issue_map."canonical_id"
FROM issue_map
WHERE ticket_issue."issue_option_id" = issue_map."id"
	AND issue_map."id" <> issue_map."canonical_id";
--> statement-breakpoint
WITH issue_map AS (
	SELECT
		"id",
		first_value("id") OVER (
			PARTITION BY "label"
			ORDER BY "created_at", "id"
		) AS "canonical_id"
	FROM "repair_issue_options"
)
DELETE FROM "repair_issue_options" AS duplicate
USING issue_map
WHERE duplicate."id" = issue_map."id"
	AND issue_map."id" <> issue_map."canonical_id";
--> statement-breakpoint
ALTER TABLE "repair_issue_options" DROP CONSTRAINT "repair_issue_options_category_id_categories_id_fk";
--> statement-breakpoint
DROP INDEX "repair_issue_options_category_label_uidx";--> statement-breakpoint
DROP INDEX "repair_issue_options_category_status_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "repair_issue_options_label_uidx" ON "repair_issue_options" USING btree ("label");--> statement-breakpoint
CREATE INDEX "repair_issue_options_status_idx" ON "repair_issue_options" USING btree ("status");--> statement-breakpoint
ALTER TABLE "repair_issue_options" DROP COLUMN "category_id";