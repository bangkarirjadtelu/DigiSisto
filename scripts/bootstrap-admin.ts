import { config as loadEnv } from 'dotenv';
import { and, eq } from 'drizzle-orm';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { withDirectDb } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { auditLogs, roles, users } from '../db/schema.js';
import { hashPassword } from '../server/lib/security.js';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

function getPasswordValidationError(password: string): string | null {
  if (password.length < 12) {
    return 'Kata sandi Super Admin minimal 12 karakter.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Kata sandi Super Admin wajib mengandung kombinasi huruf BESAR, huruf kecil, dan angka.';
  }
  return null;
}

async function promptIfMissing(label: string, current?: string): Promise<string> {
  if (current && current.trim()) {
    return current.trim();
  }
  if (!input.isTTY) {
    throw new Error(
      `Variabel lingkungan untuk "${label}" belum disetel pada mode non-interaktif.`,
    );
  }
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(`${label}: `);
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function readMaskedLine(label: string): Promise<string> {
  output.write(`${label}: `);
  const chars: string[] = [];
  const wasRaw = input.isRaw;
  input.setRawMode(true);
  input.resume();
  input.setEncoding('utf8');

  try {
    await new Promise<void>((resolve, reject) => {
      const onData = (chunk: string) => {
        for (const ch of chunk) {
          if (ch === '\u0003') {
            output.write('\n');
            cleanup();
            reject(new Error('Dibatalkan oleh pengguna.'));
            return;
          }
          if (ch === '\r' || ch === '\n') {
            output.write('\n');
            cleanup();
            resolve();
            return;
          }
          if (ch === '\u007f' || ch === '\b') {
            if (chars.length > 0) {
              chars.pop();
              output.write('\b \b');
            }
            continue;
          }
          if (ch >= ' ') {
            chars.push(ch);
            output.write('*');
          }
        }
      };

      const cleanup = () => {
        input.off('data', onData);
        input.setRawMode(Boolean(wasRaw));
        input.pause();
      };

      input.on('data', onData);
    });
  } finally {
    if (input.isTTY) {
      input.setRawMode(Boolean(wasRaw));
    }
  }

  return chars.join('');
}

async function promptHiddenPassword(current?: string): Promise<string> {
  if (current && current.trim()) {
    const err = getPasswordValidationError(current);
    if (err) throw new Error(err);
    return current;
  }
  if (!input.isTTY) {
    throw new Error(
      'Password Super Admin wajib dimasukkan melalui terminal interaktif tersembunyi atau environment variable lokal.',
    );
  }

  console.log(
    '\nSyarat kata sandi: minimal 12 karakter, wajib ada huruf BESAR, huruf kecil, dan angka.',
  );

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const password = await readMaskedLine('Kata Sandi Super Admin (tersembunyi)');
    const err = getPasswordValidationError(password);
    if (err) {
      console.log(`⚠️  ${err} (percobaan ${attempt}/3)\n`);
      continue;
    }

    const confirm = await readMaskedLine('Konfirmasi Kata Sandi');
    if (password !== confirm) {
      console.log(`⚠️  Konfirmasi kata sandi tidak cocok. (percobaan ${attempt}/3)\n`);
      continue;
    }

    return password;
  }

  throw new Error('Gagal memvalidasi kata sandi setelah 3 percobaan.');
}

async function main() {
  await runMigrations();

  const email = (
    await promptIfMissing('Email Super Admin (BOOTSTRAP_ADMIN_EMAIL)', process.env.BOOTSTRAP_ADMIN_EMAIL)
  ).toLowerCase();
  const name = await promptIfMissing(
    'Nama Lengkap Super Admin (BOOTSTRAP_ADMIN_NAME)',
    process.env.BOOTSTRAP_ADMIN_NAME,
  );
  const password = await promptHiddenPassword(process.env.BOOTSTRAP_ADMIN_PASSWORD);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email Super Admin tidak valid.');
  }
  const passwordErr = getPasswordValidationError(password);
  if (passwordErr) {
    throw new Error(passwordErr);
  }

  await withDirectDb(async (db) => {
    const roleRows = await db
      .select()
      .from(roles)
      .where(eq(roles.code, 'super_admin'))
      .limit(1);
    const superRole = roleRows[0];
    if (!superRole) {
      throw new Error('Role super_admin belum tersedia di database.');
    }

    const existingAdmins = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(and(eq(users.roleId, superRole.id), eq(users.isActive, true)));

    const forceUpdate = process.argv.includes('--update-existing');
    const targetExisting = existingAdmins.find((a) => a.email === email);

    if (existingAdmins.length > 0 && !forceUpdate && !targetExisting) {
      throw new Error(
        'Akun Super Admin aktif sudah ada. Gunakan panel manajemen pengguna atau tambahkan --update-existing bila memang dimaksudkan.',
      );
    }

    const passwordHash = await hashPassword(password);

    if (targetExisting) {
      await db
        .update(users)
        .set({ name, passwordHash, isActive: true, updatedAt: new Date() })
        .where(eq(users.id, targetExisting.id));

      await db.insert(auditLogs).values({
        actorUserId: targetExisting.id,
        actorEmail: email,
        actorRole: 'super_admin',
        action: 'BOOTSTRAP_SUPER_ADMIN_UPDATED',
        resourceType: 'user',
        resourceId: targetExisting.id,
        status: 'SUCCESS',
      });

      console.log(`Akun Super Admin (${email}) berhasil diperbarui.`);
      return;
    }

    const inserted = await db
      .insert(users)
      .values({
        roleId: superRole.id,
        name,
        email,
        passwordHash,
        isActive: true,
      })
      .returning({ id: users.id, email: users.email });

    await db.insert(auditLogs).values({
      actorUserId: inserted[0]!.id,
      actorEmail: email,
      actorRole: 'super_admin',
      action: 'BOOTSTRAP_SUPER_ADMIN_CREATED',
      resourceType: 'user',
      resourceId: inserted[0]!.id,
      status: 'SUCCESS',
    });

    console.log(`Akun Super Admin pertama (${email}) berhasil dibuat.`);
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Bootstrap Super Admin gagal:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
