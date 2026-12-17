import { join, resolve } from 'node:path';

/**
 * Where accounts, sessions and notes live on disk. Defaults to ./data
 * (relative to the directory you start the server from) and can be
 * overridden with the DATA_DIR environment variable.
 */
export const DATA_DIR = process.env.DATA_DIR ?? resolve(process.cwd(), 'data');

export const USERS_FILE = join(DATA_DIR, 'users.json');
export const SESSIONS_FILE = join(DATA_DIR, 'sessions.json');

export function userDir(username: string): string {
	return join(DATA_DIR, 'users', username);
}
