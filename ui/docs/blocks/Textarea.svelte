<script lang="ts">
import Textarea from "../../primitives/Textarea.svelte";

let about = $state("I can help you to manage\nyour reddit account");
</script>

<section>
    <h2>Textarea</h2>
    <div class="ui-card">
        <Textarea placeholder="Enter bot description" />
        <Textarea placeholder="About" bind:value={about} />
    </div>
</section>
