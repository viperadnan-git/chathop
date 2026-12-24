<script lang="ts">
import PageFooter from "$ui/patterns/PageFooter.svelte";
import Link from "$ui/primitives/Link.svelte";
import { project } from "../project";
import { openTelegramLink } from "../telegram";
</script>

<PageFooter>
    Free and open source ·
    <Link href={project.repo}>Source on GitHub</Link> ·
    <Link onclick={() => openTelegramLink("https://t.me/vipercommunity")}
        >Community</Link
    >
</PageFooter>
