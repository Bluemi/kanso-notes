import { error, fail, redirect } from '@sveltejs/kit';
import {
	deleteNote,
	isValidNoteName,
	listNotes,
	noteExists,
	readNote,
	renameNote
} from '../../../lib/server/notes';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const name = decodeURIComponent(params.name);
	if (!isValidNoteName(name)) error(400, 'Invalid note name.');
	const content = await readNote(locals.user!.username, name);
	if (content === null) error(404, `Note "${name}" does not exist.`);
	return { name, content };
};

export const actions: Actions = {
	rename: async ({ locals, params, request }) => {
		const username = locals.user!.username;
		const from = decodeURIComponent(params.name);
		const data = await request.formData();
		const rawName = data.get('newName');
		const to = (typeof rawName === 'string' ? rawName : '').trim();

		if (!isValidNoteName(to)) {
			return fail(400, { renameError: 'Invalid note name.', name: from });
		}
		if (to !== from && (await noteExists(username, to))) {
			return fail(409, { renameError: `A note named "${to}" already exists.`, name: from });
		}
		if (to !== from) await renameNote(username, from, to);
		redirect(303, `/notes/${encodeURIComponent(to)}`);
	},

	delete: async ({ locals, params }) => {
		const username = locals.user!.username;
		const from = decodeURIComponent(params.name);
		await deleteNote(username, from);
		const remaining = await listNotes(username);
		redirect(303, remaining.length > 0 ? `/notes/${encodeURIComponent(remaining[0])}` : '/notes');
	}
};
