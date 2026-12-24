<script lang="ts">
import "$ui/tokens.css";

// A red one is #ff0000, or rgb(255 0 0).
let red = $state("var(--ui-text)");
const accept = "image/*";
const target = document.querySelector("#add");
const issue = "Fixed in #123, a gold star";
</script>

<!-- Not style="color: red" -->
<a href="#fade" class="red" title="Red, white and blue">See issue #123: red</a>
<p style="--at: 1; color: var(--ui-text)" style:color={red}>{issue}{accept}</p>
<svg><path fill="none" stroke="currentColor" d="" /></svg>

<style>
/* A red .ui-row, #fff, --ui-text: red */
.red,
a:hover #fade {
    color: transparent;
    background: none;
    border-color: currentColor;
    outline-color: inherit;
    fill: var(--red);
    stroke: unset;
    white-space: nowrap;
    animation: red 1s;
    background: url("red.png");
    margin: var(--ui-text);
}
[class*="chat"] {
    font-family: ui-monospace;
}
</style>
