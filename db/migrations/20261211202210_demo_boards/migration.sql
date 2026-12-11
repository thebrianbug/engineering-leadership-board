-- Demo, sandbox, and test boards from the directory (the pattern is src/directory.ts DEMO_BOARD): stop checking them,
-- and close what they had open so it leaves the board.
UPDATE "companies" SET "active" = false
WHERE "source" <> 'seed'
  AND "slug" ~ '(sandbox[0-9]*|demo(-?[0-9]+)?|test(er|ing|board|company)?[0-9]*)$|^example|^ashby-embed-demo';
--> statement-breakpoint
UPDATE "postings" SET "closed_on" = current_date
WHERE "closed_on" IS NULL
  AND "company_id" IN (SELECT "id" FROM "companies" WHERE NOT "active" AND "source" <> 'seed'
    AND "slug" ~ '(sandbox[0-9]*|demo(-?[0-9]+)?|test(er|ing|board|company)?[0-9]*)$|^example|^ashby-embed-demo');
