<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<div class="login-wrap">
	<div class="login-card">
		<div class="brand">
			<span class="kanji">簡</span>
			<span class="name">Kanso Notes</span>
		</div>

		{#if form?.error}
			<p class="form-error" role="alert">{form.error}</p>
		{/if}

		<form method="POST">
			<label>
				<span class="field-name">Username</span>
				<input
					name="username"
					type="text"
					autocomplete="username"
					required
					value={form?.username ?? ''}
				/>
			</label>
			<label>
				<span class="field-name">Password</span>
				<input name="password" type="password" autocomplete="current-password" required />
			</label>
			<button class="btn" type="submit">Sign in</button>
		</form>

		<p class="login-hint">Accounts are created by the server administrator.</p>
	</div>
</div>
