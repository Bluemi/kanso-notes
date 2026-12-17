import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { SESSIONS_FILE } from './paths.ts';

export const SESSION_COOKIE = 'kanso_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

/**
 * Whether session cookies carry the `Secure` flag. Defaults to on in
 * production; set SECURE_COOKIES=0 if you serve plain HTTP (not recommended).
 */
export const SECURE_COOKIES = process.env.SECURE_COOKIES
	? /^(1|true|yes)$/i.test(process.env.SECURE_COOKIES)
	: process.env.NODE_ENV === 'production';

interface SessionRecord {
	username: string;
	expiresAt: number; // epoch ms
}

/** Map of sha256(token) -> record, so the file never contains usable tokens. */
const sessions = new Map<string, SessionRecord>();
let loading: Promise<void> | undefined;
let saving: Promise<void> = Promise.resolve();

function key(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

async function load(): Promise<void> {
	loading ??= (async () => {
		try {
			const raw = await readFile(SESSIONS_FILE, 'utf8');
			const data: unknown = JSON.parse(raw);
			if (data && typeof data === 'object') {
				for (const [tokenKey, record] of Object.entries(data)) {
					sessions.set(tokenKey, record as SessionRecord);
				}
			}
			sweep();
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
		}
	})();
	return loading;
}

function persist(): Promise<void> {
	saving = saving.then(async () => {
		await mkdir(dirname(SESSIONS_FILE), { recursive: true });
		const payload = JSON.stringify(Object.fromEntries(sessions), null, 2) + '\n';
		const tmp = `${SESSIONS_FILE}.${randomBytes(6).toString('hex')}.tmp`;
		await writeFile(tmp, payload, 'utf8');
		await rename(tmp, SESSIONS_FILE);
	});
	return saving;
}

function sweep(): void {
	const now = Date.now();
	for (const [tokenKey, record] of sessions) {
		if (record.expiresAt < now) sessions.delete(tokenKey);
	}
}

export async function createSession(username: string): Promise<{ token: string; maxAge: number }> {
	await load();
	const token = randomBytes(32).toString('hex');
	sessions.set(key(token), { username, expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000 });
	await persist();
	return { token, maxAge: SESSION_TTL_SECONDS };
}

/** Returns the username for a valid session token, or null. */
export async function verifySession(token: string): Promise<string | null> {
	await load();
	const record = sessions.get(key(token));
	if (!record) return null;
	if (record.expiresAt < Date.now()) {
		sessions.delete(key(token));
		void persist();
		return null;
	}
	return record.username;
}

export async function destroySession(token: string): Promise<void> {
	await load();
	if (sessions.delete(key(token))) await persist();
}
