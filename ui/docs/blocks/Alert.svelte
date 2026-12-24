<script lang="ts">
import Alert from "../../patterns/Alert.svelte";
</script>

<section>
    <h2>Alert</h2>
    <div class="alerts">
        <Alert>
            The bot is no longer an admin of this channel. Add it again to go
            on.
        </Alert>
        <Alert tone="info">Changes apply to new messages only.</Alert>
    </div>
</section>

<style>
.alerts {
    display: grid;
    gap: var(--ui-gap);
}
</style>
