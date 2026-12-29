-- Read-only schema inspection for the CodeBench C++ migration.
-- This script reads information_schema only. Expected application table count: 13.

SELECT COUNT(*) AS application_table_count
FROM information_schema.tables
WHERE table_schema = 'codebench_cpp' AND table_type = 'BASE TABLE';

SELECT table_name, engine, table_collation
FROM information_schema.tables
WHERE table_schema = 'codebench_cpp' AND table_type = 'BASE TABLE'
ORDER BY table_name;

SELECT table_name, column_name, ordinal_position
FROM information_schema.key_column_usage
WHERE table_schema = 'codebench_cpp' AND constraint_name = 'PRIMARY'
ORDER BY table_name, ordinal_position;

SELECT table_name, constraint_name, column_name,
       referenced_table_name, referenced_column_name
FROM information_schema.key_column_usage
WHERE table_schema = 'codebench_cpp' AND referenced_table_name IS NOT NULL
ORDER BY table_name, constraint_name, ordinal_position;

SELECT table_name, constraint_name, column_name, ordinal_position
FROM information_schema.key_column_usage
WHERE table_schema = 'codebench_cpp'
  AND constraint_name IN (
    SELECT constraint_name
    FROM information_schema.table_constraints
    WHERE table_schema = 'codebench_cpp' AND constraint_type = 'UNIQUE'
  )
ORDER BY table_name, constraint_name, ordinal_position;

SELECT table_name, column_name, data_type, column_type, is_nullable,
       column_default, character_set_name, collation_name
FROM information_schema.columns
WHERE table_schema = 'codebench_cpp'
  AND (table_name = 'problems' AND column_name IN ('starter_code', 'starter_code_cpp')
       OR table_name = 'submissions' AND column_name IN
          ('language', 'status', 'source_code', 'execution_time_ms', 'memory_usage_kb')
       OR table_name = 'submission_results' AND column_name IN
          ('execution_time_ms', 'memory_usage_kb')
       OR table_name = 'user_progress' AND column_name IN
          ('attempts', 'solved', 'first_solved_at')
       OR table_name = 'users' AND column_name = 'password_hash')
ORDER BY table_name, ordinal_position;

SELECT table_name, constraint_name, check_clause
FROM information_schema.check_constraints
JOIN information_schema.table_constraints USING (constraint_schema, constraint_name)
WHERE constraint_schema = 'codebench_cpp' AND constraint_type = 'CHECK'
ORDER BY table_name, constraint_name;
