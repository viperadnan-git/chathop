<script lang="ts">
import Avatar from "../../primitives/Avatar.svelte";

const names = ["Ada", "Viper", "Mia", "Lydia", "Cy", "Bo", "Pam"];
</script>

<section>
    <h2>Avatar</h2>
    <div class="line">
        {#each names as name, seed (name)}
            <Avatar {name} {seed} />
        {/each}
    </div>
    <div class="line">
        <Avatar name="Photo" src="/icon.svg" />
        <Avatar name="Broken photo" src="data:," seed={5} />
        <Avatar name="Lydia" seed={3} size="var(--ui-media)" />
        <Avatar name="Photo" src="/icon.svg" size="var(--ui-media)" />
    </div>
</section>
