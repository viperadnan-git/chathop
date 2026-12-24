<script lang="ts">
import Input from "../../primitives/Input.svelte";
import TextButton from "../../primitives/TextButton.svelte";

let name = $state("Reddit Bot");
let user = $state("viperadnan");
let editing = $state(false);
</script>

<section>
    <h2>Input</h2>
    <div class="ui-card">
        <Input label="Name" bind:value={name} />
        <Input label="Website" type="url" placeholder="Enter URL" />
        <Input label="Command" prefix="/" value="start" />
        <Input label="Pattern" value="^/start" mono />
    </div>
    <div class="ui-card">
        <Input label="Recipient" bind:value={user} status="error" clearable />
    </div>
    <div class="ui-card">
        <Input label="Username" value="@example_bot" readonly />
    </div>
    <div class="ui-card">
        <Input label="Title" placeholder="At most 5 characters" maxlength={5} />
    </div>
    <!-- Mounted by a tap: on load it would take the page's focus. -->
    {#if editing}
        <div class="ui-card">
            <Input label="Name" placeholder="Autofocus" autofocus />
        </div>
    {:else}
        <TextButton label="Autofocus" onclick={() => (editing = true)} />
    {/if}
</section>
