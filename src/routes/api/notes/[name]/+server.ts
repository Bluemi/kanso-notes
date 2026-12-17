import { error, json } from '@sveltejs/kit';
import { isValidNoteName, readNote, writeNote } from '../../../../lib/server/notes';
import type { RequestHandler } from './$types';

const MAX_NOTE_BYTES = 2 * 1024 * 1024; // 2 MB

function requireUser(locals: App.Locals): string {
	if (!locals.user) error(401, 'Unauthorized');
	return locals.user.username;
}

export const GET: RequestHandler = async ({ locals, params }) => {
	const username = requireUser(locals);
	const name = decodeURIComponent(params.name);
	if (!isValidNoteName(name)) error(400, 'Invalid note name.');
	const content = await readNote(username, name);
	if (content === null) error(404, 'Note not found.');
	return json({ name, content });
};

/** Save note content. POST is accepted as well so navigator.sendBeacon works. */
async function save({
	locals,
	request,
	params
}: {
	locals: App.Locals;
	request: Request;
	params: { name: string };
}): Promise<Response> {
	const username = requireUser(locals);
	const name = decodeURIComponent(params.name);
	if (!isValidNoteName(name)) return json({ error: 'invalid note name' }, { status: 400 });

	const content = await request.text();
	if (Buffer.byteLength(content, 'utf8') > MAX_NOTE_BYTES) {
		return json({ error: 'note too large' }, { status: 413 });
	}

	await writeNote(username, name, content);
	return json({ ok: true });
}

export const PUT: RequestHandler = save;
export const POST: RequestHandler = save;
