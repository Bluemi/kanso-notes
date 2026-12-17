import { redirect } from '@sveltejs/kit';
import { untitledName, writeNote } from '../../lib/server/notes';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
	const { notes } = await parent();
	if (notes.length > 0) redirect(303, `/notes/${encodeURIComponent(notes[0])}`);
	return {};
};

export const actions: Actions = {
	create: async ({ locals }) => {
		const username = locals.user!.username;
		const name = await untitledName(username);
		await writeNote(username, name, '');
		redirect(303, `/notes/${encodeURIComponent(name)}`);
	}
};
