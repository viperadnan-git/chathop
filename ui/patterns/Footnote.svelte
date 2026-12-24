<script lang="ts">
import type { Snippet } from "svelte";

let { tone = "", children }: { tone?: "" | "danger"; children: Snippet } =
    $props();
</script>

<p class="ui-footnote {tone}">{@render children()}</p>

<style>
.ui-footnote {
    margin: 8px 0 0;
    padding: 0 var(--ui-row-pad);
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    overflow-wrap: anywhere;
}
.danger {
    color: var(--ui-danger);
}
</style>
