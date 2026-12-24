<script lang="ts">
import IconButton from "../../primitives/IconButton.svelte";

const onclick = () => {};
</script>

<section>
    <h2>IconButton</h2>
    {#each ["ghost", "normal"] as const as variant (variant)}
        <div class="line">
            {#each [["accent", "edit"], ["danger", "trash"]] as const as [tone, name] (tone)}
                <IconButton {name} label="Default" {tone} {variant} {onclick} />
                <div class="ui-pressed">
                    <IconButton
                        {name}
                        label="Pressed"
                        {tone}
                        {variant}
                        {onclick}
                    />
                </div>
                <IconButton
                    {name}
                    label="Disabled"
                    {tone}
                    {variant}
                    disabled
                    {onclick}
                />
            {/each}
        </div>
    {/each}
</section>
