import { Pool } from "pg";
import { cleanStoredResearchInputs, researchInputFingerprintSecret } from "@askrigor/evidence-repository";

async function main() {
  const secret = researchInputFingerprintSecret(process.env);
  const connection = process.env.ASKRIGOR_LIVING_EVIDENCE_WRITER_DATABASE_URL;
  if (!connection) throw new Error();
  const url = new URL(connection);
  const recovery = process.argv[2];
  if (recovery !== undefined) {
    if (!/^[a-z][a-z0-9_]{0,62}$/u.test(recovery) || url.pathname === "/" + recovery) throw new Error();
    url.pathname = "/" + recovery;
  }
  const pool = new Pool({ connectionString: url.toString(), max: 1 });
  try {
    const { rows: [role] } = await pool.query("SELECT current_user AS name");
    if (role?.name !== "askrigor_migrator") throw new Error();
    const counts = await cleanStoredResearchInputs(pool, "living_evidence", secret);
    process.stdout.write(JSON.stringify(counts) + "\n");
  } finally { await pool.end(); }
}
main().catch(() => { process.stderr.write("RESEARCH_INPUT_CLEANUP_FAILED\n"); process.exitCode = 1; });
