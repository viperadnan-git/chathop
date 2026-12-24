<script lang="ts">
import TextButton from "../../primitives/TextButton.svelte";

const onclick = () => {};
</script>

<section>
    <h2>TextButton</h2>
    {#each ["accent", "danger"] as const as tone (tone)}
        <div class="line">
            <TextButton label="Edit" {tone} {onclick} />
            <div class="ui-pressed">
                <TextButton label="Pressed" {tone} {onclick} />
            </div>
            <TextButton label="Disabled" {tone} disabled {onclick} />
        </div>
    {/each}
</section>
