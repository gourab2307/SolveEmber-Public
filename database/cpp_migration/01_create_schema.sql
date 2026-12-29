-- CodeBench C++ migration schema. Based on the original CodeBench MySQL schemas.
-- Target: the already-created, empty codebench_cpp database (MySQL 8.4).
-- Run only after verifying the selected database is codebench_cpp.
-- No data, views, triggers, or stored routines are created here.
-- Node.js owns submission finalization and user_progress updates in one transaction.
-- first_solved_at must be set from the first accepted submission timestamp and never overwritten.
-- password_hash retains VARCHAR(255); bcryptjs hashes fit, while legacy Werkzeug scrypt
-- hashes require a compatible verifier or password reset during account migration.
-- language values are application identifiers; the Judge0 language ID belongs in runtime config.

USE codebench_cpp;

-- users
CREATE TABLE users (
    user_id INT AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    auth_provider VARCHAR(50) NOT NULL DEFAULT 'local',
    account_status ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_status CHECK (account_status IN ('active', 'inactive', 'suspended'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- problems
CREATE TABLE problems (
    problem_id INT AUTO_INCREMENT,
    title VARCHAR(200) NOT NULL,
    slug VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    difficulty ENUM('Easy', 'Medium', 'Hard') NOT NULL,
    topic VARCHAR(100) NOT NULL,
    constraints_text TEXT,
    sample_input TEXT,
    sample_output TEXT,
    starter_code TEXT NOT NULL,
    starter_code_cpp TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT pk_problems PRIMARY KEY (problem_id),
    CONSTRAINT uq_problems_slug UNIQUE (slug),
    CONSTRAINT chk_problems_difficulty CHECK (difficulty IN ('Easy', 'Medium', 'Hard'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- patterns
CREATE TABLE patterns (
    pattern_id INT AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    learning_guidance TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pk_patterns PRIMARY KEY (pattern_id),
    CONSTRAINT uq_patterns_slug UNIQUE (slug),
    CONSTRAINT uq_patterns_name UNIQUE (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- concepts
CREATE TABLE concepts (
    concept_id INT AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pk_concepts PRIMARY KEY (concept_id),
    CONSTRAINT uq_concepts_slug UNIQUE (slug),
    CONSTRAINT uq_concepts_name UNIQUE (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- test_cases
CREATE TABLE test_cases (
    test_case_id INT AUTO_INCREMENT,
    problem_id INT NOT NULL,
    input_data TEXT NOT NULL,
    expected_output TEXT NOT NULL,
    is_sample BOOLEAN NOT NULL DEFAULT FALSE,
    explanation TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT pk_test_cases PRIMARY KEY (test_case_id),
    INDEX idx_test_cases_problem_sample (problem_id, is_sample),
    CONSTRAINT fk_test_cases_problem FOREIGN KEY (problem_id)
        REFERENCES problems (problem_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- submissions
CREATE TABLE submissions (
    submission_id INT AUTO_INCREMENT,
    user_id INT NOT NULL,
    problem_id INT NOT NULL,
    source_code MEDIUMTEXT NOT NULL,
    language VARCHAR(32) NOT NULL DEFAULT 'python',
    status ENUM('Pending', 'Running', 'Accepted', 'Wrong Answer', 'Time Limit Exceeded', 'Runtime Error', 'Compilation Error', 'Memory Limit Exceeded', 'Internal Error') NOT NULL DEFAULT 'Pending',
    execution_time_ms FLOAT NOT NULL DEFAULT 0.0,
    memory_usage_kb INT UNSIGNED NULL,
    passed_test_cases INT NOT NULL DEFAULT 0,
    total_test_cases INT NOT NULL DEFAULT 0,
    submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT pk_submissions PRIMARY KEY (submission_id),
    INDEX idx_submissions_user_date (user_id, submitted_at),
    INDEX idx_submissions_problem (problem_id),
    INDEX idx_submissions_status (status),
    CONSTRAINT fk_submissions_user FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT fk_submissions_problem FOREIGN KEY (problem_id)
        REFERENCES problems (problem_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT chk_submissions_time CHECK (execution_time_ms >= 0),
    CONSTRAINT chk_submissions_language CHECK (language IN ('python', 'cpp')),
    CONSTRAINT chk_submissions_passed CHECK (passed_test_cases >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- user_progress
CREATE TABLE user_progress (
    progress_id INT AUTO_INCREMENT,
    user_id INT NOT NULL,
    problem_id INT NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    solved BOOLEAN NOT NULL DEFAULT FALSE,
    first_solved_at DATETIME NULL,
    last_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT pk_user_progress PRIMARY KEY (progress_id),
    CONSTRAINT fk_user_progress_user FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_user_progress_problem FOREIGN KEY (problem_id)
        REFERENCES problems (problem_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT uq_user_problem UNIQUE (user_id, problem_id),
    INDEX idx_user_progress_solved (user_id, solved),
    CONSTRAINT chk_user_progress_attempts CHECK (attempts >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- problem_patterns
CREATE TABLE problem_patterns (
    problem_id INT NOT NULL,
    pattern_id INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pk_problem_patterns PRIMARY KEY (problem_id, pattern_id),
    CONSTRAINT fk_pp_problem FOREIGN KEY (problem_id)
        REFERENCES problems (problem_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_pp_pattern FOREIGN KEY (pattern_id)
        REFERENCES patterns (pattern_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- concept_prerequisites
CREATE TABLE concept_prerequisites (
    prerequisite_id INT AUTO_INCREMENT,
    concept_id INT NOT NULL,
    prerequisite_concept_id INT NOT NULL,
    relationship_strength ENUM('fundamental', 'direct', 'recommended') NOT NULL DEFAULT 'direct',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pk_concept_prerequisites PRIMARY KEY (prerequisite_id),
    CONSTRAINT fk_cp_concept FOREIGN KEY (concept_id)
        REFERENCES concepts (concept_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_cp_prereq FOREIGN KEY (prerequisite_concept_id)
        REFERENCES concepts (concept_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT uq_concept_prereq_pair UNIQUE (concept_id, prerequisite_concept_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- problem_concepts
CREATE TABLE problem_concepts (
    problem_id INT NOT NULL,
    concept_id INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pk_problem_concepts PRIMARY KEY (problem_id, concept_id),
    CONSTRAINT fk_pc_problem FOREIGN KEY (problem_id)
        REFERENCES problems (problem_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_pc_concept FOREIGN KEY (concept_id)
        REFERENCES concepts (concept_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- submission_results
CREATE TABLE submission_results (
    result_id INT AUTO_INCREMENT,
    submission_id INT NOT NULL,
    test_case_id INT NOT NULL,
    actual_output TEXT NULL,
    is_passed BOOLEAN NOT NULL DEFAULT FALSE,
    execution_time_ms FLOAT NOT NULL DEFAULT 0.0,
    memory_usage_kb INT UNSIGNED NULL,
    error_message TEXT NULL,
    
    -- Constraints
    CONSTRAINT pk_submission_results PRIMARY KEY (result_id),
    CONSTRAINT fk_sub_results_submission FOREIGN KEY (submission_id)
        REFERENCES submissions (submission_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_sub_results_testcase FOREIGN KEY (test_case_id)
        REFERENCES test_cases (test_case_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- submission_audit
CREATE TABLE submission_audit (
    audit_id INT AUTO_INCREMENT,
    submission_id INT NOT NULL,
    old_status VARCHAR(50) NULL,
    new_status VARCHAR(50) NOT NULL,
    changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    changed_by VARCHAR(100) NOT NULL DEFAULT 'system',
    
    CONSTRAINT pk_submission_audit PRIMARY KEY (audit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- user_concept_mastery
CREATE TABLE user_concept_mastery (
    mastery_id INT AUTO_INCREMENT,
    user_id INT NOT NULL,
    concept_id INT NOT NULL,
    questions_attempted INT NOT NULL DEFAULT 0,
    questions_solved INT NOT NULL DEFAULT 0,
    total_submissions INT NOT NULL DEFAULT 0,
    accepted_submissions INT NOT NULL DEFAULT 0,
    success_rate FLOAT NOT NULL DEFAULT 0.0,
    mastery_score FLOAT NOT NULL DEFAULT 0.0,
    status ENUM('insufficient_data', 'needs_practice', 'mastered') NOT NULL DEFAULT 'insufficient_data',
    last_assessed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT pk_user_concept_mastery PRIMARY KEY (mastery_id),
    CONSTRAINT fk_ucm_user FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT fk_ucm_concept FOREIGN KEY (concept_id)
        REFERENCES concepts (concept_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    CONSTRAINT uq_user_concept UNIQUE (user_id, concept_id),
    CONSTRAINT chk_ucm_attempted CHECK (questions_attempted >= 0),
    CONSTRAINT chk_ucm_solved CHECK (questions_solved >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
