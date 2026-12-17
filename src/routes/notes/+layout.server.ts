import { listNotes } from '../../lib/server/notes';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const user = locals.user; // guaranteed by hooks.server.ts
	return {
		user: { username: user?.username ?? '' },
		notes: await listNotes(user!.username)
	};
};
