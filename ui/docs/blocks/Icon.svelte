<script lang="ts">
import Icon, { iconNames } from "../../primitives/Icon.svelte";
</script>

<section>
    <h2>Icon</h2>
    <div class="grid">
        {#each iconNames as name (name)}
            <div><Icon {name} />{name}</div>
        {/each}
    </div>
    <div class="line">
        <Icon name="gear" size={20} />
        <Icon name="gear" />
        <Icon name="gear" size={64} />
        <Icon name="refresh" spin />
    </div>
</section>

<style>
.grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: var(--ui-gap);
    margin-bottom: var(--ui-gap);
}
.grid div {
    display: grid;
    justify-items: center;
    font-size: var(--ui-caption);
}
</style>
