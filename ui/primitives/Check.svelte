<script lang="ts">
import { selection } from "../telegram/haptics";

let { checked = $bindable(), label }: { checked?: boolean; label: string } =
    $props();
</script>

<label class="ui-check">
    <input type="checkbox" bind:checked onchange={() => selection()} />
    <span class="box"></span>
    <span>{label}</span>
</label>

<style>
.ui-check {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 9px;
    font-size: var(--ui-note);
    color: var(--ui-muted);
    cursor: pointer;
}
input {
    position: absolute;
    width: 0;
    height: 0;
    margin: 0;
    opacity: 0;
}
.box {
    flex: none;
    display: grid;
    place-items: center;
    width: 21px;
    height: 21px;
    border: 1.5px solid color-mix(in srgb, var(--ui-muted) 55%, transparent);
    border-radius: var(--ui-r-button);
    background: var(--ui-card);
    transition:
        background-color var(--ui-quick) var(--ui-ease),
        border-color var(--ui-quick) var(--ui-ease);
}
.box::after {
    content: "";
    width: 10px;
    height: 5.5px;
    margin-top: -2px;
    border-left: 2px solid var(--ui-on-accent);
    border-bottom: 2px solid var(--ui-on-accent);
    opacity: 0;
    transform: rotate(-45deg) scale(0.5);
    transition:
        opacity var(--ui-quick) var(--ui-ease),
        transform var(--ui-quick) var(--ui-ease);
}
input:checked + .box {
    border-color: var(--ui-button-bg);
    background: var(--ui-button-bg);
}
input:checked + .box::after {
    opacity: 1;
    transform: rotate(-45deg) scale(1);
}
input:focus-visible + .box {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
}
</style>
