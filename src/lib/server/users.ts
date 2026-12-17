import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { USERS_FILE, userDir } from './paths.ts';

/** scrypt parameters, stored implicitly: if they change, old hashes stop verifying. */
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const KEY_LENGTH = 64;

/** Lowercase, filesystem-safe account names: 2-32 chars, letters, digits, . _ - */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,31}$/;

export interface UserRecord {
	username: string;
	salt: string; // hex
	hash: string; // hex, scrypt
	createdAt: number; // epoch ms
}

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(password, salt, KEY_LENGTH, SCRYPT, (err, derived) => {
			if (err) reject(err);
			else resolve(derived);
		});
	});
}

async function readUsers(): Promise<Record<string, UserRecord>> {
	try {
		const raw = await readFile(USERS_FILE, 'utf8');
		const data: unknown = JSON.parse(raw);
		if (data && typeof data === 'object' && 'users' in data) {
			return (data as { users: Record<string, UserRecord> }).users;
		}
		return {};
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {};
		throw err;
	}
}

async function writeUsers(users: Record<string, UserRecord>): Promise<void> {
	await mkdir(dirname(USERS_FILE), { recursive: true });
	const payload = JSON.stringify({ version: 1, users }, null, 2) + '\n';
	// Write to a temp file, then rename: the store never sees a half-written file.
	const tmp = `${USERS_FILE}.${randomBytes(6).toString('hex')}.tmp`;
	await writeFile(tmp, payload, 'utf8');
	await rename(tmp, USERS_FILE);
}

async function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
	const salt = randomBytes(16);
	const hash = await scryptAsync(password, salt);
	return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

export async function getUser(username: string): Promise<UserRecord | undefined> {
	const users = await readUsers();
	return users[username];
}

/**
 * Check a password. Runs scrypt even for unknown users so that response
 * timing does not reveal which account names exist.
 */
export async function verifyUser(username: string, password: string): Promise<boolean> {
	const record = await getUser(username);
	if (!record) {
		await scryptAsync(password || 'dummy', Buffer.from('00'.repeat(16), 'hex'));
		return false;
	}
	const derived = await scryptAsync(password, Buffer.from(record.salt, 'hex'));
	const stored = Buffer.from(record.hash, 'hex');
	return derived.length === stored.length && timingSafeEqual(derived, stored);
}

export async function addUser(username: string, password: string): Promise<void> {
	if (!USERNAME_PATTERN.test(username)) {
		throw new Error(
			`Invalid username "${username}". Use 2-32 characters: lowercase letters, digits, . _ -`
		);
	}
	const users = await readUsers();
	if (users[username]) throw new Error(`User "${username}" already exists.`);
	users[username] = { username, ...(await hashPassword(password)), createdAt: Date.now() };
	await writeUsers(users);
	await mkdir(userDir(username), { recursive: true });
}

export async function setPassword(username: string, password: string): Promise<void> {
	const users = await readUsers();
	if (!users[username]) throw new Error(`User "${username}" does not exist.`);
	users[username] = { ...users[username], ...(await hashPassword(password)) };
	await writeUsers(users);
}

/** Removes the account. Notes on disk are kept; deleting them is left to an operator. */
export async function removeUser(username: string): Promise<boolean> {
	const users = await readUsers();
	if (!users[username]) return false;
	delete users[username];
	await writeUsers(users);
	return true;
}

export async function listUsernames(): Promise<string[]> {
	const users = await readUsers();
	return Object.keys(users).sort();
}
