import { sql } from '../src/db.ts';

const schema = await Bun.file(new URL('../db/schema.sql', import.meta.url)).text();
await sql.unsafe(schema);
console.log('schema applied');
await sql.close();
