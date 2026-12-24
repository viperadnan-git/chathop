<script lang="ts">
const set = (el: HTMLElement) => el.style.setProperty("--ui-text", "inherit");
</script>

<p {@attach set}>Set</p>
<p style="--ui-text: inherit">Inline</p>
<p style:--ui-text="inherit">Directive</p>

<style>
p {
    --ui-text: inherit;
}
</style>
