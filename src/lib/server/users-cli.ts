/**
 * Account management CLI, meant to be run through scripts/user.sh:
 *
 *   node src/lib/server/users-cli.ts list
 *   printf '%s' 'secret' | node src/lib/server/users-cli.ts add alice
 *
 * Passwords are read from stdin so they never appear in the process list.
 */
import { addUser, listUsernames, removeUser, setPassword, USERNAME_PATTERN } from './users.ts';
import { userDir } from './paths.ts';

async function readStdin(): Promise<string> {
	if (process.stdin.isTTY) return '';
	let input = '';
	process.stdin.setEncoding('utf8');
	for await (const chunk of process.stdin) input += chunk;
	// Trim exactly one trailing newline; the password itself is kept intact.
	return input.replace(/\r?\n$/, '');
}

function die(message: string): never {
	console.error(`error: ${message}`);
	process.exit(1);
}

function usage(): never {
	console.error('usage: users-cli <add|passwd|remove|list> [username]');
	process.exit(2);
}

async function main(argv: string[]): Promise<void> {
	const [command, username] = argv;

	switch (command) {
		case 'list': {
			const names = await listUsernames();
			if (names.length === 0) console.log('(no accounts yet)');
			else for (const name of names) console.log(name);
			break;
		}
		case 'add': {
			if (!username) usage();
			if (!USERNAME_PATTERN.test(username)) {
				die(
					`invalid username "${username}". Use 2-32 characters: lowercase letters, digits, . _ -`
				);
			}
			const password = await readStdin();
			if (!password) die('no password on stdin (use scripts/user.sh or pipe it in)');
			await addUser(username, password);
			console.log(`Created user "${username}" and note folder ${userDir(username)}/`);
			break;
		}
		case 'passwd': {
			if (!username) usage();
			const password = await readStdin();
			if (!password) die('no password on stdin (use scripts/user.sh or pipe it in)');
			await setPassword(username, password);
			console.log(`Password updated for "${username}". Existing sessions stay valid.`);
			break;
		}
		case 'remove': {
			if (!username) usage();
			const removed = await removeUser(username);
			if (!removed) die(`user "${username}" does not exist`);
			console.log(`Removed user "${username}". Their notes were kept in ${userDir(username)}/`);
			break;
		}
		default:
			usage();
	}
}

main(process.argv.slice(2)).catch((err: unknown) => {
	die(err instanceof Error ? err.message : String(err));
});
