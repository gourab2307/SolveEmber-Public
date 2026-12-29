import { drivers } from './drivers/definitions.js';
import { config } from '../config/env.js';
const correctedDataIds = new Set([41, 117, 120, 150, 176]);
let correctedDataVerified = false;
export function setCorrectedDataVerified(value) { correctedDataVerified = value === true; }
let oracleDataVerified = false;
export function setOracleDataVerified(value) { oracleDataVerified = value === true; }
export function getDriver(problemId, slug) {
  const id = Number(problemId), driver = drivers.get(id);
  if (correctedDataIds.has(id) && (process.env.CODEBENCH_CORRECTED_CASES_V1 !== 'verified' || !correctedDataVerified)) return null;
  if ((id === 46 || id === 56) && (!config.oracleExecutionEnabled || process.env.CODEBENCH_ORACLE_CASES_V1 !== 'verified' || !oracleDataVerified)) return null;
  return driver?.slug === slug ? driver : null;
}
export function publicFunctionDetails(problemId, slug) {
  const driver = getDriver(problemId, slug);
  if (!driver) return { execution_mode: 'stdin', template_version: 1 };
  const common = { execution_mode: 'function', template_version: driver.templateVersion, starter_code_cpp: driver.template };
  if (driver.parserId === 'stateful') return { ...common, function_signature: null,
    class_signature: { name: driver.className, methods: driver.methods.map(([name, return_type, argument]) => ({ name, return_type,
      parameters: argument ? [{ name: argument.split(' ')[1], type: argument.split(' ')[0] }] : [] })) } };
  if (driver.parserId === 'codec-strings') return { ...common, function_signature: null,
    class_signature: { name: 'Codec', methods: [
      { name: 'encode', return_type: 'string', parameters: [{ name: 'strs', type: 'vector<string>&' }] },
      { name: 'decode', return_type: 'vector<string>', parameters: [{ name: 'data', type: 'string' }] },
    ] } };
  if (driver.className === 'Codec') return { ...common, function_signature: null,
    class_signature: { name: 'Codec', methods: [
      { name: 'serialize', return_type: 'string', parameters: [{ name: 'root', type: 'TreeNode*' }] },
      { name: 'deserialize', return_type: 'TreeNode*', parameters: [{ name: 'data', type: 'string' }] },
    ] } };
  return { ...common, function_signature: { name: driver.functionName, parameters: driver.parameters, return_type: driver.returnType } };
}
