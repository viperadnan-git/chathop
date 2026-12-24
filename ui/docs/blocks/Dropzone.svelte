<script lang="ts">
import Dropzone from "../../primitives/Dropzone.svelte";

let file = $state<File | null>(null);
</script>

<section>
    <h2>Dropzone</h2>
    <div class="ui-card card">
        <Dropzone
            label="Welcome picture"
            caption="What can this bot do?"
            bind:file
        />
        <Dropzone label="Picture" />
    </div>
    <p>Picked: {file?.name ?? "nothing"}</p>
</section>

<style>
.card {
    display: grid;
    gap: 12px;
    padding: 18px var(--ui-row-pad);
}
</style>
