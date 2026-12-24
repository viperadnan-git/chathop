<script lang="ts">
import { toast } from "../../patterns/notice.svelte";
import Toast from "../../patterns/Toast.svelte";
import Button from "../../primitives/Button.svelte";
</script>

<section>
    <h2>Toast</h2>
    <div class="line">
        <Button
            label="Success"
            variant="inline"
            onclick={() => toast("Token copied to clipboard.")}
        />
        <Button
            label="Error"
            tone="danger"
            variant="inline"
            onclick={() => toast("Name is required.", "danger")}
        />
    </div>
    <Toast />
</section>
