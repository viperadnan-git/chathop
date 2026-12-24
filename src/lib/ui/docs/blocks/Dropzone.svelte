<script lang="ts">
import Button from "../../primitives/Button.svelte";
import Dropzone from "../../primitives/Dropzone.svelte";

let file = $state<File | null>(null);
let busy = $state(false);
</script>

<section>
    <h2>Dropzone</h2>
    <div class="ui-card">
        <Dropzone
            label="Welcome picture"
            caption="What can this bot do?"
            bind:file
            {busy}
        >
            {#snippet action(open)}
                <Button
                    label="Set Welcome Picture"
                    tone="quiet"
                    variant="pill"
                    icon="camera"
                    onclick={open}
                />
            {/snippet}
        </Dropzone>
        <Dropzone label="Picture" />
    </div>
    <label><input type="checkbox" bind:checked={busy} /> Uploading</label>
    <p>Picked: {file?.name ?? "nothing"}</p>
</section>
