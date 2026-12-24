<script lang="ts">
import Input from "../../primitives/Input.svelte";

let name = $state("Reddit Bot");
let user = $state("viperadnan");
</script>

<section>
    <h2>Input</h2>
    <div class="ui-card">
        <Input label="Name" bind:value={name} />
        <Input label="Website" type="url" placeholder="Enter URL" />
        <Input label="Pattern" value="^/start" mono />
    </div>
    <div class="ui-card">
        <Input label="Recipient" bind:value={user} status="error" clearable />
    </div>
</section>
