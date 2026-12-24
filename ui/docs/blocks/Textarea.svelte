<script lang="ts">
import Textarea from "../../primitives/Textarea.svelte";

let about = $state("I can help you to manage\nyour reddit account");
</script>

<section>
    <h2>Textarea</h2>
    <div class="ui-card">
        <Textarea label="Description" placeholder="Enter bot description" />
        <Textarea label="About" placeholder="About" bind:value={about} />
    </div>
</section>
