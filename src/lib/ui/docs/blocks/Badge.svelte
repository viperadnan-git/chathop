<script lang="ts">
import Badge from "../../primitives/Badge.svelte";
</script>

<section>
    <h2>Badge</h2>
    <div class="line">Serverless <Badge label="NEW" /></div>
    <div class="title">Serverless <Badge label="beta" variant="super" /></div>
</section>

<style>
.title {
    font-size: var(--ui-title);
    font-weight: var(--ui-weight-title);
}
</style>
