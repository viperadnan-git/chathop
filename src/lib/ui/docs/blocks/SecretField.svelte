<script lang="ts">
import SecretField from "../../primitives/SecretField.svelte";

let copied = $state(0);
</script>

<section>
    <h2>SecretField</h2>
    <div class="ui-card">
        <SecretField value={"x".repeat(46)} />
        <SecretField value="hunter2" icon="allow" />
        <SecretField value="tap-to-see-me" oncopy={() => copied++} />
    </div>
    <p>Copied: {copied}</p>
</section>
