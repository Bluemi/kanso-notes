import { fail, redirect } from '@sveltejs/kit';
import { SECURE_COOKIES, SESSION_COOKIE, createSession } from '../../lib/server/sessions';
import { verifyUser } from '../../lib/server/users';
import type { Actions, PageServerLoad } from './$types';

/** Read a text field from form data as a clean string. */
function field(data: FormData, name: string): string {
	const value = data.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

const attempts = new Map<string, { count: number; resetAt: number }>();

function tooManyAttempts(key: string): boolean {
	const entry = attempts.get(key);
	if (!entry) return false;
	if (Date.now() > entry.resetAt) {
		attempts.delete(key);
		return false;
	}
	return entry.count >= MAX_ATTEMPTS;
}

function recordFailure(key: string): void {
	const now = Date.now();
	const entry = attempts.get(key);
	if (entry && now <= entry.resetAt) {
		entry.count += 1;
	} else {
		attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
	}
}

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/notes');
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const address = getClientAddress();
		if (tooManyAttempts(address)) {
			return fail(429, {
				error: 'Too many failed attempts. Please try again in a few minutes.',
				username: ''
			});
		}

		const data = await request.formData();
		const username = field(data, 'username').toLowerCase();
		const rawPassword = data.get('password');
		const password = typeof rawPassword === 'string' ? rawPassword : '';

		if (!username || !password) {
			return fail(400, { error: 'Enter your username and password.', username });
		}

		if (!(await verifyUser(username, password))) {
			recordFailure(address);
			return fail(401, { error: 'Invalid username or password.', username });
		}

		attempts.delete(address);
		const { token, maxAge } = await createSession(username);
		cookies.set(SESSION_COOKIE, token, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: SECURE_COOKIES,
			maxAge
		});
		redirect(303, '/notes');
	}
};
