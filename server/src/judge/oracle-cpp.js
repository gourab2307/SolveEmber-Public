// Only the helper declarations appear before solution.cpp. The answer arrives at runtime.
export const oracleDeclarations = `bool isBadVersion(int version);\nint guess(int number);\n`;
export const oracleImplementation = `namespace {
int oracleUpper = 0, oracleTarget = 0, oracleCalls = 0;
constexpr int oracleCallLimit = 64;
void configureOracle(int n, int answer) { oracleUpper = n; oracleTarget = answer; oracleCalls = 0; }
void checkOracleQuery(int value) {
    if (value < 1 || value > oracleUpper) throw runtime_error("Invalid oracle query");
    if (++oracleCalls > oracleCallLimit) throw runtime_error("Oracle query limit exceeded");
}
}
bool isBadVersion(int version) { checkOracleQuery(version); return version >= oracleTarget; }
int guess(int number) { checkOracleQuery(number); return number == oracleTarget ? 0 : number < oracleTarget ? 1 : -1; }
`;
export const oracleReader = `int n, privateAnswer; if (!(cin >> n >> privateAnswer) || n < 1 || privateAnswer < 1 || privateAnswer > n) return 1; configureOracle(n, privateAnswer);`;
