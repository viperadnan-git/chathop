<script lang="ts">
import StableText from "../../patterns/StableText.svelte";
import Toggle from "../../primitives/Toggle.svelte";

let on = $state(false);
</script>

<section>
    <h2>StableText</h2>
    <div class="line">
        <Toggle label="Which text" bind:checked={on} />
    </div>
    <StableText
        options={{
            off: "Off.",
            on: "On. This one is long enough to need a second line, and the line below stays where it is.",
        }}
        active={on ? "on" : "off"}
    />
    <p>The line below.</p>
</section>
