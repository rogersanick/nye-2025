// Creates the tables. Safe to run again. Usage: npm run db:setup
import { readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'

const sql = neon(process.env.DATABASE_URL)
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8')
for (const statement of schema.replace(/--.*$/gm, '').split(';')) {
  if (statement.trim()) await sql.query(statement)
}
console.log(
  await sql`select table_name from information_schema.tables where table_schema = 'public'`,
)
