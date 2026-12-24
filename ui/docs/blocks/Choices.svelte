<script lang="ts">
import Choices from "../../primitives/Choices.svelte";

const options = [
    { value: "channel", label: "Channel", icon: "channel" },
    { value: "group", label: "Group", icon: "group" },
] as const;
let mode = $state<string>(options[0].value);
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
    <div class="ui-card">
        <Choices
            {options}
            value={mode}
            label="Mode"
            onpick={(value) => (mode = value)}
        />
    </div>
    <p>Picked: {picked}</p>
</section>
