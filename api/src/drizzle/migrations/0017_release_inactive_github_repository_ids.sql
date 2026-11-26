UPDATE "Repository" AS repository
SET "github_repository_id" = NULL
WHERE repository."github_repository_id" IS NOT NULL
  AND (
    repository."deleted_at" IS NOT NULL
    OR EXISTS (
      SELECT 1
      FROM "Project" AS project
      WHERE project."id" = repository."project"
        AND project."deleted_at" IS NOT NULL
    )
  );
