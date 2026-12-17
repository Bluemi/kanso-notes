import { json, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { SESSION_COOKIE, verifySession } from './lib/server/sessions';

export const handle: Handle = async ({ event, resolve }) => {
	// Same-origin check for state-changing requests. Form actions have their own
	// origin check built into SvelteKit; this covers the plain /api endpoints.
	if (event.request.method !== 'GET' && event.request.method !== 'HEAD') {
		const origin = event.request.headers.get('origin');
		if (origin !== null && origin !== event.url.origin) {
			return json({ error: 'cross-origin request blocked' }, { status: 403 });
		}
	}

	const token = event.cookies.get(SESSION_COOKIE);
	const username = token ? await verifySession(token) : null;
	event.locals.user = username ? { username } : null;

	const { pathname } = event.url;
	if (!event.locals.user) {
		if (pathname.startsWith('/api/')) {
			return json({ error: 'unauthorized' }, { status: 401 });
		}
		if (pathname !== '/' && pathname !== '/login') redirect(303, '/login');
	} else if (pathname === '/' || pathname === '/login') {
		redirect(303, '/notes');
	}

	const response = await resolve(event);
	if (event.locals.user) {
		// Personal content: never let a shared browser or proxy cache it.
		response.headers.set('cache-control', 'no-store');
	}
	return response;
};
