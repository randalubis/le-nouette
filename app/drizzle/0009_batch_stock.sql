-- Per-product sales cap for the current batch. Remaining = quota minus units in non-cancelled orders since started_at (derived, not stored).
CREATE TABLE "batch_stock" (
	"product_id" text PRIMARY KEY NOT NULL,
	"quota" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "batch_stock" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- One row per product, started now at quota 0: orders placed before this migration never count as sold,
-- and the founder sets the first totals with "Simpan total".
INSERT INTO "batch_stock" ("product_id") VALUES ('milieu'), ('grande') ON CONFLICT DO NOTHING;
