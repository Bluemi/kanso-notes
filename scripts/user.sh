#!/usr/bin/env bash
# Kanso account management. Accounts are created on the server only —
# there is no sign-up page.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

NODE="${NODE_BIN:-node}"

cli() {
	"$NODE" src/lib/server/users-cli.ts "$@"
}

usage() {
	cat <<'EOF'
usage: scripts/user.sh <command> [username]

commands:
  add <username>      Create an account (prompts for the password twice)
  passwd <username>   Reset the password of an existing account
  remove <username>   Delete an account (notes on disk are kept)
  list                List all accounts

usernames: 2-32 characters, lowercase letters, digits and . _ -
data lives in ./data, override with the DATA_DIR environment variable
EOF
}

ask_password() {
	local label=$1 answer
	read -rsp "$label" answer
	echo >&2
	printf '%s' "$answer"
}

case "${1:-help}" in
add)
	username="${2:?usage: user.sh add <username>}"
	pw1="$(ask_password "Password for ${username}: ")"
	if [ -z "$pw1" ]; then
		echo "Passwords must not be empty." >&2
		exit 1
	fi
	pw2="$(ask_password "Repeat password:      ")"
	if [ "$pw1" != "$pw2" ]; then
		echo "Passwords do not match." >&2
		exit 1
	fi
	printf '%s' "$pw1" | cli add "$username"
	;;
	passwd)
		username="${2:?usage: user.sh passwd <username>}"
		pw1="$(ask_password "New password for ${username}: ")"
		if [ -z "$pw1" ]; then
			echo "Passwords must not be empty." >&2
			exit 1
		fi
		pw2="$(ask_password "Repeat password:            ")"
		if [ "$pw1" != "$pw2" ]; then
			echo "Passwords do not match." >&2
			exit 1
		fi
		printf '%s' "$pw1" | cli passwd "$username"
		;;
	remove)
		username="${2:?usage: user.sh remove <username>}"
		read -rp "Remove account ${username}? Notes are kept. [y/N] " answer
		if [ "$answer" = "y" ] || [ "$answer" = "Y" ]; then
			cli remove "$username"
		else
			echo "Aborted."
		fi
		;;
	list)
		cli list
		;;
	help | -h | --help)
		usage
		;;
	*)
		usage >&2
		exit 2
		;;
esac
