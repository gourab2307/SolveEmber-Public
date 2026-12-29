-- Original public demo data for an empty local codebench_cpp schema.
-- Contains no production problems, hidden tests, or private judge answers.
-- Browsing and learning APIs work; these demo slugs have no execution drivers.
START TRANSACTION;

INSERT INTO problems
  (problem_id, title, slug, description, difficulty, topic, constraints_text,
   sample_input, sample_output, starter_code, starter_code_cpp)
VALUES
  (1001, 'Pair Total', 'sample-pair-total',
   'Given two integers, return their sum.', 'Easy', 'Arithmetic',
   'Each input is an integer between -1000 and 1000.',
   '4 9', '13', '# Write a function that returns the sum.',
   '// TODO: implement a function that returns the sum.');

INSERT INTO problems
  (problem_id, title, slug, description, difficulty, topic, constraints_text,
   sample_input, sample_output, starter_code, starter_code_cpp)
VALUES
  (1002, 'Reverse a Word', 'sample-reverse-word',
   'Given a single word, return its characters in reverse order.', 'Easy', 'Strings',
   'The word contains 1 to 100 lowercase English letters.',
   'ember', 'rebme', '# Write a function that reverses the word.',
   '// TODO: implement a function that reverses the word.');

INSERT INTO test_cases (test_case_id, problem_id, input_data, expected_output, is_sample, explanation)
VALUES
  (1001, 1001, '4 9', '13', TRUE, 'The two values add to 13.'),
  (1002, 1002, 'ember', 'rebme', TRUE, 'The letters appear in reverse order.');

INSERT INTO patterns (pattern_id, name, slug, category, description, learning_guidance)
VALUES (1001, 'Direct Computation', 'sample-direct-computation', 'Fundamentals',
  'Compute a result directly from the given values.', 'Identify the required operation and its input types.');

INSERT INTO concepts (concept_id, name, slug, category, description)
VALUES
  (1001, 'Integer Operations', 'sample-integer-operations', 'Fundamentals',
   'Use basic arithmetic on bounded integer values.'),
  (1002, 'String Traversal', 'sample-string-traversal', 'Fundamentals',
   'Read characters in a chosen order.');

INSERT INTO problem_patterns (problem_id, pattern_id) VALUES (1001, 1001);
INSERT INTO problem_concepts (problem_id, concept_id) VALUES (1001, 1001), (1002, 1002);

COMMIT;
