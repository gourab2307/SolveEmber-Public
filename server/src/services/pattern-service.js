import { execute } from '../config/database.js';

const completed = "'Accepted','Wrong Answer','Compilation Error','Runtime Error','Time Limit Exceeded','Memory Limit Exceeded'";
const number = value => Number(value ?? 0);
const escapeLike = value => `%${value.replace(/[\\%_]/g, '\\$&')}%`;
const problemColumns = `p.problem_id, p.title, p.slug, p.difficulty, p.topic,
  EXISTS(SELECT 1 FROM submissions s WHERE s.user_id = ? AND s.problem_id = p.problem_id AND s.status = 'Accepted') AS is_solved,
  (SELECT COUNT(*) FROM submissions s WHERE s.user_id = ? AND s.problem_id = p.problem_id AND s.status IN (${completed})) AS user_attempts`;
const patternColumns = `pt.pattern_id, pt.name, pt.slug, pt.category, pt.description, pt.learning_guidance,
  COUNT(DISTINCT pp.problem_id) AS total_questions,
  COUNT(DISTINCT CASE WHEN p.difficulty = 'Easy' THEN p.problem_id END) AS easy_count,
  COUNT(DISTINCT CASE WHEN p.difficulty = 'Medium' THEN p.problem_id END) AS medium_count,
  COUNT(DISTINCT CASE WHEN p.difficulty = 'Hard' THEN p.problem_id END) AS hard_count`;

export function createPatternService(query = execute) {
  const rows = async (sql, parameters = []) => (await query(sql, parameters))[0];
  const decorate = row => ({ ...row, total_questions: number(row.total_questions), easy_count: number(row.easy_count),
    medium_count: number(row.medium_count), hard_count: number(row.hard_count) });
  return {
    async summary() {
      const [row] = await rows('SELECT COUNT(DISTINCT pt.pattern_id) AS pattern_count, COUNT(DISTINCT pt.category) AS category_count, COUNT(DISTINCT pp.problem_id) AS mapped_problem_count FROM patterns pt LEFT JOIN problem_patterns pp ON pp.pattern_id = pt.pattern_id WHERE pt.is_active = 1');
      return { pattern_count: number(row.pattern_count), category_count: number(row.category_count), mapped_problem_count: number(row.mapped_problem_count) };
    },
    async categories() {
      return (await rows('SELECT DISTINCT category FROM patterns WHERE is_active = 1 ORDER BY category')).map(row => row.category);
    },
    async list({ category, search, userId }) {
      const conditions = ['pt.is_active = 1'];
      const params = [];
      if (category) { conditions.push('pt.category = ?'); params.push(category); }
      if (search) { conditions.push("pt.name LIKE ? ESCAPE '\\\\'"); params.push(escapeLike(search)); }
      const patterns = await rows(`SELECT ${patternColumns} FROM patterns pt LEFT JOIN problem_patterns pp ON pp.pattern_id = pt.pattern_id LEFT JOIN problems p ON p.problem_id = pp.problem_id WHERE ${conditions.join(' AND ')} GROUP BY pt.pattern_id ORDER BY pt.category, pt.pattern_id`, params);
      const progress = userId ? await rows(`SELECT pp.pattern_id, COUNT(DISTINCT CASE WHEN s.status = 'Accepted' THEN s.problem_id END) AS solved_count,
        COUNT(DISTINCT s.problem_id) AS attempted_count FROM problem_patterns pp JOIN submissions s ON s.problem_id = pp.problem_id AND s.user_id = ? AND s.status IN (${completed}) GROUP BY pp.pattern_id`, [userId]) : [];
      const byId = new Map(progress.map(row => [row.pattern_id, row]));
      return patterns.map(raw => { const row = decorate(raw); const stats = byId.get(row.pattern_id);
        const solved_count = number(stats?.solved_count);
        return { ...row, solved_count, attempted_count: number(stats?.attempted_count),
          completion_percentage: row.total_questions ? Math.round(solved_count / row.total_questions * 1000) / 10 : 0 };
      });
    },
    async detail(identifier, { difficulty, search, userId }) {
      const byId = /^\d+$/.test(identifier);
      const [header] = await rows(`SELECT pattern_id, name, slug, category, description, learning_guidance FROM patterns WHERE ${byId ? 'pattern_id' : 'slug'} = ? AND is_active = 1`, [byId ? Number(identifier) : identifier]);
      if (!header) return null;
      const conditions = ['pp.pattern_id = ?'];
      const params = [userId ?? 0, userId ?? 0, header.pattern_id];
      if (difficulty) { conditions.push('p.difficulty = ?'); params.push(difficulty); }
      if (search) { conditions.push("p.title LIKE ? ESCAPE '\\\\'"); params.push(escapeLike(search)); }
      const questions = (await rows(`SELECT ${problemColumns} FROM problem_patterns pp JOIN problems p ON p.problem_id = pp.problem_id WHERE ${conditions.join(' AND ')} ORDER BY FIELD(p.difficulty, 'Easy','Medium','Hard'), p.problem_id`, params))
        .map(row => ({ ...row, is_solved: Boolean(row.is_solved), user_attempts: number(row.user_attempts) }));
      const solved_count = questions.filter(row => row.is_solved).length;
      return { ...header, questions, total_questions: questions.length, solved_count,
        attempted_count: questions.filter(row => row.user_attempts > 0).length,
        easy_count: questions.filter(row => row.difficulty === 'Easy').length,
        medium_count: questions.filter(row => row.difficulty === 'Medium').length,
        hard_count: questions.filter(row => row.difficulty === 'Hard').length,
        completion_percentage: questions.length ? Math.round(solved_count / questions.length * 1000) / 10 : 0 };
    },
  };
}
export const patternService = createPatternService();
