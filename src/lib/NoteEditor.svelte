<script lang="ts">
	import { Crepe } from '@milkdown/crepe';
	import '@milkdown/crepe/theme/common/style.css';
	import { beforeNavigate } from '$app/navigation';
	import { onMount } from 'svelte';

	let { name, initial }: { name: string; initial: string } = $props();

	let rootEl = $state<HTMLDivElement | undefined>();

	let mode = $state<'wysiwyg' | 'source'>('wysiwyg');
	// The component is remounted (keyed) per note, so capturing the initial
	// markdown here is on purpose.
	// svelte-ignore state_referenced_locally
	let content = $state(initial);
	// svelte-ignore state_referenced_locally
	let saved = $state(initial);
	let status = $state<'saved' | 'saving' | 'dirty' | 'error'>('saved');

	const statusText = $derived(
		status === 'saved'
			? 'Saved'
			: status === 'saving'
				? 'Saving…'
				: status === 'dirty'
					? 'Unsaved'
					: 'Save failed — click to retry'
	);

	let crepe: Crepe | undefined;
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;
	let queue: Promise<void> = Promise.resolve();
	let applying = false;

	const saveUrl = $derived(`/api/notes/${encodeURIComponent(name)}`);

	function markDirty() {
		if (content === saved) return;
		status = 'dirty';
		if (debounceTimer) clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => void flush(), 900);
	}

	/** Persist pending changes. Pass useBeacon on unload, when fetch may be cancelled. */
	function flush(useBeacon = false): Promise<void> {
		if (debounceTimer) {
			clearTimeout(debounceTimer);
			debounceTimer = undefined;
		}
		if (content === saved) return Promise.resolve();
		if (useBeacon && navigator.sendBeacon) {
			const ok = navigator.sendBeacon(saveUrl, new Blob([content], { type: 'text/plain' }));
			if (ok) {
				saved = content;
				status = 'saved';
				return Promise.resolve();
			}
		}
		queue = queue.then(async () => {
			if (content === saved) return;
			status = 'saving';
			try {
				const response = await fetch(saveUrl, {
					method: 'PUT',
					headers: { 'content-type': 'text/plain' },
					body: content,
					credentials: 'same-origin'
				});
				if (!response.ok) throw new Error(`save failed with ${response.status}`);
				saved = content;
				status = debounceTimer ? 'dirty' : 'saved';
			} catch {
				status = 'error';
			}
		});
		return queue;
	}

	function fileToDataUrl(file: File): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => {
				if (typeof reader.result === 'string') resolve(reader.result);
				else reject(new Error('Could not read the image as a data URL.'));
			};
			reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
			reader.readAsDataURL(file);
		});
	}

	function switchMode(next: 'wysiwyg' | 'source') {
		if (next === mode) return;
		mode = next;
		if (next === 'wysiwyg' && crepe) {
			applying = true;
			crepe.setMarkdown(content);
			applying = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void flush();
		}
	}

	function handlePageHide() {
		void flush(true);
	}

	onMount(() => {
		void mountEditor();
		// Client-only teardown. Do NOT use `onDestroy` for `window`/`document`
		// cleanup: in Svelte 5 its callback also runs on the server when Kit
		// tears down the SSR tree, which crashes with "window is not defined".
		return () => {
			if (debounceTimer) clearTimeout(debounceTimer);
			window.removeEventListener('pagehide', handlePageHide);
			void crepe?.destroy();
		};
	});

	async function mountEditor() {
		if (!rootEl) return;
		// Load only the theme variant the user actually sees.
		const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
		await import(dark ? '@milkdown/crepe/theme/frame-dark.css' : '@milkdown/crepe/theme/frame.css');

		crepe = new Crepe({
			root: rootEl,
			defaultValue: initial,
			featureConfigs: {
				[Crepe.Feature.Placeholder]: { text: 'Start writing…' },
				[Crepe.Feature.ImageBlock]: { onUpload: fileToDataUrl }
			}
		});
		crepe.on((listener) => {
			listener.markdownUpdated((_ctx, markdown) => {
				if (applying || markdown === content) return;
				content = markdown;
				markDirty();
			});
		});
		await crepe.create();
		window.addEventListener('pagehide', handlePageHide);
	}

	// Kit's beforeNavigate cannot await; flush() still finishes before unload
	// because pagehide fires after navigation starts and sends a keepalive request.
	beforeNavigate((nav) => void flush(nav.willUnload));
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="editor-area">
	<div class="editor-bar">
		<div class="mode-switch" role="group" aria-label="Editor mode">
			<button type="button" class:active={mode === 'wysiwyg'} onclick={() => switchMode('wysiwyg')}>
				Rich text
			</button>
			<button type="button" class:active={mode === 'source'} onclick={() => switchMode('source')}>
				Markdown
			</button>
		</div>
		{#if status === 'error'}
			<button
				type="button"
				class="save-status error"
				title="Click to retry saving"
				onclick={() => void flush()}
			>
				{statusText}
			</button>
		{:else}
			<span class="save-status" role="status">{statusText}</span>
		{/if}
	</div>

	<div class="editor-scroll" data-mode={mode}>
		<div class="editor-pane wysiwyg">
			<div bind:this={rootEl}></div>
		</div>
		<div class="editor-pane source">
			<textarea
				class="source-input"
				bind:value={content}
				oninput={markDirty}
				spellcheck="false"
				aria-label="Markdown source"></textarea>
		</div>
	</div>
</div>
