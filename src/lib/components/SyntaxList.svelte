<script lang="ts">
import Item from "$ui/patterns/Item.svelte";

// Rows for a Section.
let { items }: { items: [string, string][] } = $props();
</script>

{#each items as [literal, what] (literal)}
    {const [head, ...rest] = $derived(literal.split(" "))}
    <Item>
        <div class="item">
            <code>
                <span class="head">{head}</span>{#if rest.length}<span
                        class="args">&nbsp;{rest.join(" ")}</span
                    >{/if}
            </code>
            <span class="what">{what}</span>
        </div>
    </Item>
{/each}

<style>
.item {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: var(--ui-row-block) var(--ui-row-pad);
}
code {
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
    font-size: var(--ui-note);
    line-height: 1.35;
    overflow-wrap: anywhere;
}
.head {
    color: var(--ui-accent);
    font-weight: 500;
}
.args {
    color: var(--ui-muted);
}
.what {
    font-size: var(--ui-caption);
    line-height: 18px;
    color: var(--ui-muted);
}
</style>
