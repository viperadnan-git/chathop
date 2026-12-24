<script lang="ts">
let {
    label,
    variant = "filled",
}: {
    label: string;
    /** super: plain muted text raised beside a title. */
    variant?: "filled" | "super";
} = $props();
</script>

<span class="ui-badge {variant}">{label}</span>

<style>
.ui-badge {
    display: inline-block;
    flex-shrink: 0;
    white-space: nowrap;
}
.filled {
    padding: 0 5.5px;
    border-radius: var(--ui-r-badge);
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
    font-size: var(--ui-badge);
    font-weight: var(--ui-weight-button);
    line-height: 17px;
}
/* Moved, not vertical-align: that would make the title's line taller. */
.super {
    position: relative;
    top: -8px;
    color: var(--ui-muted);
    font-size: var(--ui-body);
    font-weight: 400;
    line-height: 1;
}
</style>
