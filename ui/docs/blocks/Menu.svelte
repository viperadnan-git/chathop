<script lang="ts">
import Menu from "../../primitives/Menu.svelte";

let open = $state(false);
const id = $props.id();
let picked = $state("nothing");
const pick = (what: string) => () => (picked = what);
</script>

<section>
    <h2>Menu</h2>
    <div class="line">
        <Menu
            {id}
            bind:open
            label="Picture"
            items={[
                { label: "Replace picture", onclick: pick("replace") },
                { label: "Remove picture", onclick: pick("remove") },
            ]}
        />
        <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={id}
            onclick={() => (open = !open)}>Picture</button
        >
        <span>Picked: {picked}</span>
    </div>
</section>
