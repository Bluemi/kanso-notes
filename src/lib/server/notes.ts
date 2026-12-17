import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { userDir } from './paths.ts';

const INVALID_CHARS =
	// eslint-disable-next-line no-control-regex -- control characters are exactly what we reject
	/[\\/:*?"<>|\u0000-\u001f\u007f]/;

/**
 * Note titles are plain file names (without the .md extension), so they must
 * not contain path separators, control characters, or leading/trailing dots.
 */
export function isValidNoteName(name: string): boolean {
	return (
		name.length > 0 &&
		name.length <= 100 &&
		!INVALID_CHARS.test(name) &&
		!name.includes('..') &&
		!name.startsWith('.') &&
		!name.endsWith('.') &&
		!name.startsWith(' ') &&
		!name.endsWith(' ')
	);
}

function notePath(username: string, name: string): string {
	return join(userDir(username), `${name}.md`);
}

function isNotFound(err: unknown): boolean {
	return (err as NodeJS.ErrnoException).code === 'ENOENT';
}

export async function listNotes(username: string): Promise<string[]> {
	try {
		const entries = await readdir(userDir(username), { withFileTypes: true });
		return entries
			.filter((e) => e.isFile() && e.name.endsWith('.md'))
			.map((e) => e.name.slice(0, -'.md'.length))
			.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
	} catch (err) {
		if (isNotFound(err)) return [];
		throw err;
	}
}

export async function noteExists(username: string, name: string): Promise<boolean> {
	try {
		return (await stat(notePath(username, name))).isFile();
	} catch (err) {
		if (isNotFound(err)) return false;
		throw err;
	}
}

export async function readNote(username: string, name: string): Promise<string | null> {
	try {
		return await readFile(notePath(username, name), 'utf8');
	} catch (err) {
		if (isNotFound(err)) return null;
		throw err;
	}
}

export async function writeNote(username: string, name: string, content: string): Promise<void> {
	await mkdir(userDir(username), { recursive: true });
	const target = notePath(username, name);
	const tmp = `${target}.${randomBytes(6).toString('hex')}.tmp`;
	await writeFile(tmp, content, 'utf8');
	await rename(tmp, target);
}

export async function deleteNote(username: string, name: string): Promise<void> {
	try {
		await unlink(notePath(username, name));
	} catch (err) {
		if (!isNotFound(err)) throw err;
	}
}

export async function renameNote(username: string, from: string, to: string): Promise<void> {
	if (!(await noteExists(username, from))) throw new Error(`Note "${from}" does not exist.`);
	if (await noteExists(username, to)) throw new Error(`Note "${to}" already exists.`);
	await rename(notePath(username, from), notePath(username, to));
}

/** First free "Untitled"-style name for a new note. */
export async function untitledName(username: string): Promise<string> {
	const taken = new Set(await listNotes(username));
	if (!taken.has('Untitled')) return 'Untitled';
	for (let i = 2; ; i++) {
		const candidate = `Untitled ${i}`;
		if (!taken.has(candidate)) return candidate;
	}
}
