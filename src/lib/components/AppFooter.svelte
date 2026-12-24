<script lang="ts">
import PageFooter from "$ui/patterns/PageFooter.svelte";
import Link from "$ui/primitives/Link.svelte";
import { project } from "../project";
import { openLink, openTelegramLink } from "../telegram";
import Brand from "./Brand.svelte";
</script>

<PageFooter>
    <a
        class="repo"
        href={project.repo}
        target="_blank"
        rel="noreferrer"
        onclick={(event) => {
            event.preventDefault();
            openLink(project.repo);
        }}
    >
        <Brand name="github" size={12} />
        Source on GitHub
    </a>
    Free and open source ·
    <Link onclick={() => openTelegramLink("https://t.me/vipercommunity")}
        >Community</Link
    >
</PageFooter>

<style>
.repo {
    display: flex;
    align-items: center;
    gap: 5px;
    width: fit-content;
    min-height: 26px;
    margin: 0 auto var(--ui-note-gap);
    padding: 0 10px;
    border-radius: var(--ui-r-pill);
    background: var(--ui-inset);
    color: var(--ui-text);
    font-size: var(--ui-caption);
    font-weight: var(--ui-weight-button);
    transition: opacity var(--ui-quick) var(--ui-ease);
}
.repo:active {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
</style>
