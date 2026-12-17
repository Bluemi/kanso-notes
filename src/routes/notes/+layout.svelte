<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let filter = $state('');

	const visibleNotes = $derived.by(() => {
		const q = filter.trim().toLowerCase();
		if (!q) return data.notes;
		return data.notes.filter((name) => name.toLowerCase().includes(q));
	});

	const currentPath = $derived(page.url.pathname);
</script>

<div class="app">
	<aside class="sidebar">
		<div class="brand">
			<span class="kanji">簡</span>
			<span class="name">Kanso Notes</span>
		</div>

		<div class="sidebar-top">
			<form method="POST" action="/notes?/create">
				<button class="btn" type="submit" title="Create a new note">+ New note</button>
			</form>
			<input
				class="filter-input"
				type="search"
				placeholder="Filter notes…"
				bind:value={filter}
				aria-label="Filter notes"
			/>
		</div>

		<nav class="note-list" aria-label="Notes">
			{#each visibleNotes as name (name)}
				{@const href = `/notes/${encodeURIComponent(name)}`}
				<a {href} class:active={currentPath === href} title={name}>
					{name}
				</a>
			{:else}
				<p class="empty">{data.notes.length ? 'No match.' : 'No notes yet.'}</p>
			{/each}
		</nav>

		<footer class="side-foot">
			<span class="who">{data.user.username}</span>
			<form method="POST" action="/logout">
				<button class="btn ghost small" type="submit">Sign out</button>
			</form>
		</footer>
	</aside>

	<main class="main">
		{@render children()}
	</main>
</div>
