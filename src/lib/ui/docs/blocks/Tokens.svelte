<script lang="ts">
const type = [
    ["title", "--ui-weight-title"],
    ["heading", "--ui-weight-heading"],
    ["body", "400"],
    ["note", "400"],
    ["caption", "400"],
];
// Background, then the text colours that sit on it.
const surfaces = [
    ["page", "text", "muted", "accent", "danger"],
    ["card", "text", "muted", "accent", "danger"],
    ["inset", "text", "muted"],
    ["menu", "text", "muted", "accent"],
    ["menu-hover", "text"],
    ["button-bg", "on-accent"],
    ["danger-bg", "on-danger"],
    ["toggle-off", "on-danger"],
    ["separator", "text"],
];
const radii = ["card", "field", "button", "main-button", "pill"];
const peers = [1, 2, 3, 4, 5, 6, 7];
</script>

<section>
    <h2>Type</h2>
    {#each type as [name, weight] (name)}
        <p
            style:font-size="var(--ui-{name})"
            style:font-weight={weight.startsWith("--")
                ? `var(${weight})`
                : weight}
        >
            {name}
        </p>
    {/each}

    <h2>Surfaces</h2>
    {#each surfaces as [bg, ...texts] (bg)}
        <div class="swatch" style:background="var(--ui-{bg})">
            {#each texts as text, i (text)}
                <span style:color="var(--ui-{text})">
                    {i ? text : `${bg} / ${text}`}
                </span>
            {/each}
        </div>
    {/each}

    <h2>Radii</h2>
    <div class="line">
        {#each radii as name (name)}
            <div class="radius" style:border-radius="var(--ui-r-{name})">
                {name}
            </div>
        {/each}
    </div>

    <h2>Peers</h2>
    <div class="line">
        {#each peers as n (n)}
            <div class="peer" style:background="var(--ui-peer-{n})">{n}</div>
        {/each}
    </div>
</section>

<style>
h2 {
    margin: var(--ui-section-gap) 0 var(--ui-gap);
    font-size: var(--ui-heading);
    font-weight: var(--ui-weight-heading);
}

p {
    margin: 0;
}

.swatch {
    display: flex;
    align-items: center;
    gap: var(--ui-gutter);
    min-height: var(--ui-row);
    padding: 0 var(--ui-gutter);
}

.line {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-gap);
}

.radius {
    display: grid;
    place-items: center;
    height: var(--ui-button);
    padding: 0 var(--ui-gutter);
    background: var(--ui-card);
    font-size: var(--ui-caption);
}

.peer {
    display: grid;
    place-items: center;
    width: var(--ui-avatar);
    height: var(--ui-avatar);
    border-radius: var(--ui-r-pill);
    color: var(--ui-on-accent);
    font-weight: var(--ui-weight-button);
}
</style>
