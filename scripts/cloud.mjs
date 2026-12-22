// Talks to the Supabase database using the address kept in .env, which stays out of git and out of
// the app. Nothing here prints the address or its password, not even inside an error.
//
//   npm run cloud:look    what is in the database now (read only)
//   npm run cloud:check   which migrations are missing (changes nothing)
//   npm run cloud:push    apply the missing migrations
//   npm run cloud:test    who can read and write, checked with test accounts that are undone
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const LOOK = `
select 'table' as kind, table_schema || '.' || table_name as name
  from information_schema.tables
 where table_schema not in ('pg_catalog', 'information_schema', 'auth', 'storage', 'realtime',
       'extensions', 'vault', 'graphql', 'graphql_public', 'pgbouncer', 'net', 'cron')
union all
select 'readable without signing in', n.nspname || '.' || c.relname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')
   and has_table_privilege('anon', c.oid, 'select')
union all
select 'accounts', count(*)::text from auth.users
order by 1, 2`;

const COMMANDS = {
  look: ['db', 'query', '--read-only', LOOK],
  check: ['db', 'push', '--dry-run'],
  push: ['db', 'push', '--yes'],
  test: ['db', 'query', '--yes', '--file', 'supabase/checks/access.sql'],
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readAddress() {
  const files = fs.readdirSync(root).filter((name) => /^\.env(\.local)?$/i.test(name));
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const line = /^\s*(?:SUPABASE_DB_URL\s*=\s*)?["']?(postgres(?:ql)?:\/\/.+?)["']?\s*$/im.exec(
      text,
    );
    if (line) return line[1];
  }
  return fail('Falta SUPABASE_DB_URL en el archivo .env. Mira .env.example.');
}

/** Dashboard addresses carry the password as typed, but in a URL signs like # and * need encoding. */
function parseAddress(address) {
  const parts = /^postgres(?:ql)?:\/\/([^:@/]+):(.*)@([^@/]+)\/([^?]*)(\?.*)?$/.exec(address);
  if (!parts) return fail('SUPABASE_DB_URL no parece una dirección de Postgres.');
  const [, user, password, host, database, query = ''] = parts;
  if (/^\[.*\]$/.test(password))
    return fail('Cambia [YOUR-PASSWORD] por la contraseña de la base.');
  const alreadyEncoded = /%[0-9a-f]{2}/i.test(password) && !/[^\w.~%-]/.test(password);
  const encoded = alreadyEncoded ? password : encodeURIComponent(password);
  return {
    url: `postgresql://${user}:${encoded}@${host}/${database}${query}`,
    secrets: [password, encoded, decodeURIComponent(encoded)],
  };
}

const command = COMMANDS[process.argv[2]];
if (!command) fail('Usa: npm run cloud:look, cloud:check, cloud:push o cloud:test');

const { url, secrets } = parseAddress(readAddress());
const hide = (text) => {
  let clean = text.replace(/postgres(?:ql)?:\/\/\S+/gi, '<base de datos>');
  for (const secret of secrets) clean = clean.replaceAll(secret, '<contraseña>');
  return clean;
};

// Run from the supabase folder's parent, but through node so no shell ever sees the address.
const pkg = path.join(root, 'node_modules/supabase');
const { bin } = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
const entry = path.join(pkg, typeof bin === 'string' ? bin : bin.supabase);
const args = [...command.slice(0, 2), `--remote=${url}`, ...command.slice(2)];
const [program, programArgs] = /\.(c|m)?js$/.test(entry)
  ? [process.execPath, [entry, ...args]]
  : [entry, args];

const child = spawn(program, programArgs, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
for (const stream of [child.stdout, child.stderr]) {
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => (output += chunk));
}
child.on('error', (err) => fail(hide(err.message)));
child.on('close', (code) => {
  console.log(hide(output).trim());
  if (process.argv[2] === 'test') console.log(code === 0 ? 'Permisos y subida: todo bien.' : 'Algo falló.');
  process.exitCode = code ?? 1;
});
