<script lang="ts">
import { alert, ask } from "../../patterns/confirm.svelte";
import Dialog from "../../patterns/Dialog.svelte";
import Button from "../../primitives/Button.svelte";

let answer = $state("none");

async function remove() {
    const yes = await ask(
        "Delete this bot?",
        "Its token stops working at once. This can't be undone.",
        "Delete",
    );
    answer = yes ? "delete" : "cancel";
}
</script>

<section>
    <h2>Dialog</h2>
    <div class="line">
        <Button label="Ask" variant="inline" onclick={remove} />
        <Button
            label="Alert"
            tone="quiet"
            variant="inline"
            onclick={() => alert("Saved", ["The first line.", "The second."])}
        />
    </div>
    <p>Answer: {answer}</p>
    <Dialog />
</section>
