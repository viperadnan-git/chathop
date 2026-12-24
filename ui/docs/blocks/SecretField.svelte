<script lang="ts">
import SecretField from "../../primitives/SecretField.svelte";
</script>

<section>
    <h2>SecretField</h2>
    <div class="ui-card card">
        <SecretField value={"x".repeat(46)} />
        <SecretField value="hunter2" icon="allow" />
    </div>
</section>

<style>
.card {
    display: grid;
    gap: var(--ui-gap);
    padding: var(--ui-row-pad);
}
</style>
