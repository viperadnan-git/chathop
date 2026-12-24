<script lang="ts">
import { isBlankReplacement, replacementIssue } from "$config";
import Footnote from "$ui/patterns/Footnote.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import Input from "$ui/primitives/Input.svelte";
import Toggle from "$ui/primitives/Toggle.svelte";
import type { RouteConfig } from "../types";

let { rules = $bindable() }: { rules: RouteConfig["caption"]["replace"] } =
    $props();

const id = $props.id();

const add = () =>
    (rules = [
        ...rules,
        { pattern: "", replacement: "", isRegex: false, caseSensitive: true },
    ]);

const remove = (i: number) => (rules = rules.filter((_, n) => n !== i));
</script>

{#each rules as rule, i (i)}
    {const blank = $derived(isBlankReplacement(rule))}
    {const issue = $derived(blank ? null : replacementIssue(rule))}
    <!-- Which of the two fields the issue is about. -->
    {const inFind = $derived(issue && replacementIssue({ ...rule, replacement: "" }))}
    {const describedby = $derived(issue || blank ? `${id}-${i}` : undefined)}

    <Section title={`#${i + 1} ${rule.isRegex ? "Pattern" : "Text"}`} compact>
        {#snippet trailing()}
            <IconButton
                name="trash"
                tone="danger"
                label="Remove replacement {i + 1}"
                onclick={() => remove(i)}
            />
        {/snippet}

        <Input
            bind:value={rule.pattern}
            label="Find"
            mono={rule.isRegex}
            placeholder="Find"
            status={inFind ? "error" : ""}
            {describedby}
        />
        <Input
            bind:value={rule.replacement}
            label="Replace with"
            placeholder="Replace with"
            status={issue && !inFind ? "error" : ""}
            {describedby}
        />
        <Row label="A regular expression">
            {#snippet trailing()}
                <Toggle bind:checked={rule.isRegex} label="A regular expression" />
            {/snippet}
        </Row>
        <!-- Stored as caseSensitive, shown as its inverse. -->
        <Row label="Ignore capitals">
            {#snippet trailing()}
                <Toggle
                    bind:checked={
                        () => !rule.caseSensitive,
                        (v) => (rule.caseSensitive = !v)
                    }
                    label="Ignore capitals"
                />
            {/snippet}
        </Row>

        {#snippet note()}
            {#if issue}
                <Footnote id={describedby} tone="danger">{issue}</Footnote>
            {:else if blank}
                <Footnote id={describedby}>
                    Not filled in yet, so it is dropped when you save.
                </Footnote>
            {/if}
        {/snippet}
    </Section>
{/each}

<Section title={rules.length ? "Add another replacement" : "Add a replacement"}>
    <Row label="Add a replacement" tone="accent" onclick={add}>
        {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
    </Row>
</Section>
