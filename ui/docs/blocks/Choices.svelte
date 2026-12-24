<script lang="ts">
import Choices from "../../primitives/Choices.svelte";

const options = [
    { value: "channel", label: "Channel", icon: "channel" },
    { value: "group", label: "Group", icon: "group" },
] as const;
let picked = $state("nothing");
</script>

<section>
    <h2>Choices</h2>
    <div class="ui-card">
        <Choices {options} onpick={(value) => (picked = value)} />
    </div>
    <div class="ui-card">
        <Choices {options} onpick={() => {}} disabled />
    </div>
    <p>Picked: {picked}</p>
</section>
