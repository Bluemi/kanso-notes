<script lang="ts">
	import NoteEditor from '#lib/NoteEditor.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const name = $derived(data.name);

	let editing = $state(false);
	let draft = $state('');
	let titleInput = $state<HTMLInputElement | undefined>();
	let titleForm = $state<HTMLFormElement | undefined>();

	// A failed rename action re-renders this page with form.renameError: reopen the
	// box, and close it again once the name actually changed (redirect after success).
	let lastName: string | undefined;
	$effect(() => {
		if (form?.renameError) editing = true;
		if (lastName === undefined) lastName = data.name;
		else if (data.name !== lastName) {
			lastName = data.name;
			editing = false;
		}
	});

	$effect(() => {
		if (editing) {
			titleInput?.focus();
			titleInput?.select();
		}
	});

	function startRename() {
		draft = name;
		editing = true;
	}

	function cancelRename() {
		editing = false;
	}

	function handleRenameKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			cancelRename();
		}
	}

	function handleRenameBlur(event: FocusEvent) {
		// Moving focus to Save/Cancel must not trigger a submit-by-blur.
		const next = event.relatedTarget;
		if (next instanceof Node && titleForm?.contains(next)) return;
		if (draft.trim() && draft.trim() !== name) {
			titleForm?.requestSubmit();
		} else {
			editing = false;
		}
	}
</script>

<svelte:head>
	<title>{name} — Kanso Notes</title>
</svelte:head>

<header class="note-head">
	<form class="title-form" method="POST" action="?/rename" bind:this={titleForm}>
		{#if editing}
			<input
				class="title-input"
				name="newName"
				bind:value={draft}
				bind:this={titleInput}
				maxlength="100"
				spellcheck="false"
				onkeydown={handleRenameKeydown}
				onblur={handleRenameBlur}
				aria-label="Note title"
			/>
			<button class="btn small" type="submit">Save</button>
			<button class="btn ghost small" type="button" onclick={cancelRename}>Cancel</button>
		{:else}
			<button type="button" class="title-btn" onclick={startRename} title="Click to rename">
				{name}
			</button>
		{/if}
	</form>

	<div class="note-actions">
		<form
			method="POST"
			action="?/delete"
			onsubmit={(event) => {
				if (!confirm(`Delete note "${name}"? This cannot be undone.`)) {
					event.preventDefault();
				}
			}}
		>
			<button class="btn danger small" type="submit">Delete</button>
		</form>
	</div>
</header>

{#key name}
	<NoteEditor {name} initial={data.content} />
{/key}

{#if form?.renameError}
	<p class="form-error" role="alert" style="margin: 8px 18px">{form.renameError}</p>
{/if}
