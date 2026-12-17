<script lang="ts">
	import { page } from '$app/state';
</script>

<div class="error-page">
	<p class="code">{page.status}</p>
	<p>{page.error?.message ?? 'Something went wrong.'}</p>
	<a href="/notes">Back to my notes</a>
</div>
