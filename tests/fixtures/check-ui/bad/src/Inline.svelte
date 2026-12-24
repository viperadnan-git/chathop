<script lang="ts">
let on = $state(false);
</script>

<p style="margin: 0; color: red">Inline</p>
<p style:color="red">Directive</p>
<p style:background-color={on ? "tomato" : undefined}>Expression</p>
<p style:color="#fff">Hex</p>
<svg><path fill="red" d="" /></svg>
