<script lang="ts">
import type { Snippet } from "svelte";

let {
    tone = "",
    id,
    children,
}: {
    tone?: "" | "danger";
    /** For the field it explains: its `describedby`. */
    id?: string;
    children: Snippet;
} = $props();
</script>

<p {id} class="ui-footnote {tone}">{@render children()}</p>

<style>
.ui-footnote {
    margin: var(--ui-note-gap) 0;
    padding: 0 var(--ui-row-pad);
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    overflow-wrap: anywhere;
}
.ui-footnote + :global(.ui-footnote) {
    margin-top: 0;
}
.danger {
    color: var(--ui-danger);
}
</style>
